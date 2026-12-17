// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/** /api/posts: compose, list, read and delete Posts. */
import { Hono } from "hono";
import type { PostInput } from "../../shared/api";
import { POST_STATUSES, type AccountId, type DeliveryId, type PostId, type PostStatus } from "../../shared/domain";
import type { AppEnv } from "../http/app-env";
import { createErrorResponse } from "../http/errors";
import { readJsonObject } from "../http/field-values";
import { createPost, duplicatePost, PostRejectedError, updatePost } from "../posts/create-post";
import { deletePostRows, findPostRow, listDeliveryIds, listPostSummaries, readPostDetail } from "../posts/post-store";
import { cancelDelivery } from "../scheduler/delivery-alarm";
import { retryDeliveries } from "../scheduler/retry-deliveries";
import { deleteAllPostMedia } from "../media/media-cleanup";

/** The /api/posts routes; signed in. */
export const postRoutes = new Hono<AppEnv>();

postRoutes.get("/", async (c) => {
  const query = c.req.query();
  const status = POST_STATUSES.includes(query.status as PostStatus) ? (query.status as PostStatus) : undefined;
  return c.json(
    await listPostSummaries(
      c.env,
      {
      status,
      accountId: query.accountId as AccountId | undefined,
      providerId: query.providerId,
      search: query.search?.trim() || undefined,
      cursor: query.cursor,
      limit: query.limit ? Number(query.limit) : undefined,
      },
      new URL(c.req.url).origin,
    ),
  );
});

postRoutes.post("/", async (c) => {
  const body = await readJsonObject(c.req.raw);
  if (!body) return createErrorResponse("validation", "Send the post as a JSON object.");
  try {
    return c.json(await createPost(c.env, body as unknown as PostInput, "web", new URL(c.req.url).origin));
  } catch (error) {
    if (error instanceof PostRejectedError) return createErrorResponse(error.code, error.message, error.field);
    throw error;
  }
});

postRoutes.get("/:postId", async (c) => {
  const detail = await readPostDetail(c.env, c.req.param("postId") as PostId, new URL(c.req.url).origin);
  return detail ? c.json(detail) : createErrorResponse("not_found", "No such post.");
});

postRoutes.patch("/:postId", async (c) => {
  const body = await readJsonObject(c.req.raw);
  if (!body) return createErrorResponse("validation", "Send the changes as a JSON object.");
  try {
    return c.json(await updatePost(c.env, c.req.param("postId") as PostId, body as Partial<PostInput>, new URL(c.req.url).origin));
  } catch (error) {
    if (error instanceof PostRejectedError) return createErrorResponse(error.code, error.message, error.field);
    throw error;
  }
});

postRoutes.post("/:postId/retry", async (c) => {
  const body = await readJsonObject(c.req.raw);
  const deliveryIds = Array.isArray(body?.deliveryIds) ? (body.deliveryIds.filter((id) => typeof id === "string") as DeliveryId[]) : undefined;
  try {
    return c.json(await retryDeliveries(c.env, c.req.param("postId") as PostId, deliveryIds, new URL(c.req.url).origin));
  } catch (error) {
    if (error instanceof PostRejectedError) return createErrorResponse(error.code, error.message, error.field);
    throw error;
  }
});

postRoutes.post("/:postId/duplicate", async (c) => {
  const body = await readJsonObject(c.req.raw);
  try {
    return c.json(await duplicatePost(c.env, c.req.param("postId") as PostId, body?.shouldCopyMedia === true, new URL(c.req.url).origin));
  } catch (error) {
    if (error instanceof PostRejectedError) return createErrorResponse(error.code, error.message, error.field);
    throw error;
  }
});

postRoutes.delete("/:postId", async (c) => {
  const postId = c.req.param("postId") as PostId;
  if (!(await findPostRow(c.env.DB, postId))) return createErrorResponse("not_found", "No such post.");
  const deliveryIds = await listDeliveryIds(c.env.DB, postId);
  // Rows first: an alarm that fires meanwhile finds nothing to do.
  await deletePostRows(c.env.DB, postId);
  await deleteAllPostMedia(c.env, postId);
  await Promise.all(deliveryIds.map((id) => cancelDelivery(c.env, id).catch((error: unknown) => console.error(`Couldn't cancel delivery ${id}:`, error))));
  return c.body(null, 204);
});
