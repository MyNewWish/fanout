// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * Checks and saves Posts: new ones, and edits to drafts and scheduled ones. The dashboard and MCP
 * both use it. A draft may be unfinished; anything that will publish is checked against every chosen
 * Account's Provider.
 */
import type { ApiErrorCode, PostDetail, PostInput } from "../../shared/api";
import { countText } from "../../shared/count-text";
import type { AccountId, DeliveryId, JsonObject, PostId, ProviderId, Schedule } from "../../shared/domain";
import { findAccount } from "../accounts/account-store";
import type { Env } from "../env";
import { createId } from "../ids";
import type { AnyProvider } from "../provider";
import { findProvider } from "../providers/registry";
import { armDelivery, cancelDelivery } from "../scheduler/delivery-alarm";
import { addPostEvent, listDeliveryIds, readPostDetail } from "./post-store";

/** Where a Post was written. */
export const POST_SOURCES = ["web", "mcp"] as const;
/** Where a Post was written. */
export type PostSource = (typeof POST_SOURCES)[number];

/** The most Accounts one Post may go to. */
const MAX_ACCOUNT_COUNT = 50;
/** No network takes more text than this; a guard against huge bodies. */
const MAX_TEXT_LENGTH = 100_000;
/** A scheduled time this far in the past still counts as "now" (clock skew, slow typing). */
const PAST_GRACE_MS = 60_000;
/** The furthest ahead a Post may be scheduled. */
const MAX_SCHEDULE_AHEAD_MS = 366 * 86_400_000;

/** Why a Post was refused, in the API's terms. */
export class PostRejectedError extends Error {
  constructor(
    readonly code: Extract<ApiErrorCode, "validation" | "needs_reconnect" | "provider_app_missing" | "conflict" | "not_found">,
    message: string,
    readonly field?: string,
  ) {
    super(message);
  }
}

/** A checked Post, ready to save. */
interface CheckedPost {
  text: string;
  textByProvider: Partial<Record<ProviderId, string>>;
  optionsByProvider: Partial<Record<ProviderId, JsonObject>>;
  targets: { accountId: AccountId; provider: AnyProvider }[];
  schedule: Schedule;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function checkSchedule(value: unknown, now: number): Schedule {
  if (!isPlainObject(value)) throw new PostRejectedError("validation", "Say when to post: now, at a time, or as a draft.", "schedule");
  if (value.kind === "now" || value.kind === "draft") return { kind: value.kind };
  if (value.kind !== "at" || typeof value.at !== "number" || !Number.isFinite(value.at)) {
    throw new PostRejectedError("validation", "Say when to post: now, at a time, or as a draft.", "schedule");
  }
  if (value.at < now - PAST_GRACE_MS) throw new PostRejectedError("validation", "That time has passed. Pick a time in the future, or post now.", "schedule");
  if (value.at > now + MAX_SCHEDULE_AHEAD_MS) throw new PostRejectedError("validation", "Posts can be scheduled up to a year ahead.", "schedule");
  return { kind: "at", at: Math.max(value.at, now) };
}

/** Checks a Post against every chosen Account's Provider. Throws PostRejectedError. */
async function checkPostInput(env: Env, input: PostInput, now: number): Promise<CheckedPost> {
  if (!isPlainObject(input)) throw new PostRejectedError("validation", "Send the post as a JSON object.");
  const schedule = checkSchedule(input.schedule, now);
  const isDraft = schedule.kind === "draft";
  const text = typeof input.text === "string" ? input.text.trim() : "";
  if (!text && !isDraft) throw new PostRejectedError("validation", "Write something to post.", "text");
  if (text.length > MAX_TEXT_LENGTH) throw new PostRejectedError("validation", "That text is far too long for any network.", "text");
  if (input.mediaIds?.length) throw new PostRejectedError("validation", "Media arrives in a later version.", "mediaIds");

  const accountIds = Array.isArray(input.accountIds) ? [...new Set(input.accountIds.filter((id): id is AccountId => typeof id === "string"))] : [];
  if (accountIds.length === 0 && !isDraft) throw new PostRejectedError("validation", "Choose at least one account.", "accountIds");
  if (accountIds.length > MAX_ACCOUNT_COUNT) throw new PostRejectedError("validation", `Choose at most ${MAX_ACCOUNT_COUNT} accounts.`, "accountIds");

  const textByProvider = isPlainObject(input.textByProvider) ? (input.textByProvider as Partial<Record<ProviderId, string>>) : {};
  const rawOptions = isPlainObject(input.optionsByProvider) ? input.optionsByProvider : {};
  const optionsByProvider: Partial<Record<ProviderId, JsonObject>> = {};
  const targets: CheckedPost["targets"] = [];
  const checkedProviders = new Set<ProviderId>();

  for (const accountId of accountIds) {
    const account = await findAccount(env.DB, accountId);
    const provider = account ? findProvider(account.providerId) : null;
    if (!account || !provider) throw new PostRejectedError("validation", "One of the chosen accounts no longer exists. Reload and choose again.", "accountIds");
    if (account.status === "needs_reconnect" && !isDraft) {
      throw new PostRejectedError("needs_reconnect", `Reconnect ${provider.name} · ${account.label} before posting to it.`, "accountIds");
    }
    targets.push({ accountId, provider });
    if (checkedProviders.has(provider.id)) continue;
    checkedProviders.add(provider.id);

    const parsed = provider.options.safeParse(rawOptions[provider.id] ?? {});
    if (!parsed.success) {
      if (isDraft) {
        // A draft keeps what was typed; it is checked when it is scheduled.
        if (isPlainObject(rawOptions[provider.id])) optionsByProvider[provider.id] = rawOptions[provider.id] as JsonObject;
        continue;
      }
      const issue = parsed.error.issues[0];
      throw new PostRejectedError("validation", `${provider.name}: ${issue?.message ?? "these options aren't valid."}`, `optionsByProvider.${provider.id}.${issue?.path.join(".") ?? ""}`);
    }
    optionsByProvider[provider.id] = parsed.data as JsonObject;
    if (isDraft) continue;

    const providerText = textByProvider[provider.id]?.trim() || text;
    const length = countText(providerText, provider.content.charCount);
    const textField = textByProvider[provider.id] ? `textByProvider.${provider.id}` : "text";
    if (length > provider.content.maxChars) {
      throw new PostRejectedError("validation", `${provider.name} allows ${provider.content.maxChars.toLocaleString("en")} characters; this is ${length.toLocaleString("en")}.`, textField);
    }
    const problem = provider.validatePost?.({ text: providerText, media: [], options: parsed.data })[0];
    if (problem) throw new PostRejectedError("validation", problem.startsWith(provider.name) ? problem : `${provider.name}: ${problem}`, textField);
  }
  return { text, textByProvider, optionsByProvider, targets, schedule };
}

/** The status, time and first events a schedule gives a Post. */
function describeSchedule(schedule: Schedule, now: number) {
  switch (schedule.kind) {
    case "draft":
      return { status: "draft", scheduledAt: null, runAt: null, events: [] } as const;
    case "now":
      return { status: "publishing", scheduledAt: null, runAt: now, events: [{ type: "publishing", message: "Started posting" }] } as const;
    case "at":
      return {
        status: "scheduled",
        scheduledAt: schedule.at,
        runAt: schedule.at,
        events: [{ type: "scheduled", message: `Scheduled for ${new Date(schedule.at).toISOString().slice(0, 16).replace("T", " ")} UTC` }],
      } as const;
  }
}

/**
 * The statements that give a Post its Deliveries and fields, and the Delivery ids to arm (none for a
 * draft). Deliveries start pending; a draft's are never armed.
 */
function buildSaveStatements(env: Env, postId: PostId, checked: CheckedPost, now: number) {
  const db = env.DB;
  const plan = describeSchedule(checked.schedule, now);
  const deliveryIds = checked.targets.map(() => createId<DeliveryId>("del"));
  const statements = [
    ...checked.targets.map(({ accountId, provider }, position) =>
      db
        .prepare(
          `INSERT INTO deliveries (id, post_id, account_id, provider_id, position, status, attempt_count, auto_retry_count, run_at, state, updated_at)
           VALUES (?, ?, ?, ?, ?, 'pending', 0, 0, ?, '{}', ?)`,
        )
        .bind(deliveryIds[position], postId, accountId, provider.id, position, plan.runAt ?? 0, now),
    ),
    ...plan.events.map((event) => addPostEvent(db, { postId, deliveryId: null, type: event.type, message: event.message, at: now })),
  ];
  return { plan, statements, deliveryIdsToArm: plan.runAt === null ? [] : deliveryIds };
}

async function armAll(env: Env, deliveryIds: DeliveryId[], runAt: number | null): Promise<void> {
  if (runAt === null) return;
  for (const deliveryId of deliveryIds) {
    try {
      await armDelivery(env, deliveryId, runAt);
    } catch (error) {
      // The Post is saved; the cron re-arms Deliveries whose alarm is missing.
      console.error(`Couldn't arm delivery ${deliveryId}:`, error);
    }
  }
}

/** Saves a new Post and starts its Deliveries. Throws PostRejectedError. */
export async function createPost(env: Env, input: PostInput, source: PostSource): Promise<PostDetail> {
  const now = Date.now();
  const checked = await checkPostInput(env, input, now);
  const postId = createId<PostId>("post");
  const db = env.DB;
  const { plan, statements, deliveryIdsToArm } = buildSaveStatements(env, postId, checked, now);
  await db.batch([
    db
      .prepare(
        `INSERT INTO posts (id, text, text_by_provider, options_by_provider, media_ids, status, scheduled_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, '[]', ?, ?, ?, ?)`,
      )
      .bind(postId, checked.text, JSON.stringify(checked.textByProvider), JSON.stringify(checked.optionsByProvider), plan.status, plan.scheduledAt, now, now),
    addPostEvent(db, { postId, deliveryId: null, type: "created", message: source === "mcp" ? "Created from an MCP client" : "Created from the web app", at: now }),
    ...statements,
  ]);
  await armAll(env, deliveryIdsToArm, plan.runAt);
  return (await readPostDetail(db, postId))!;
}

/**
 * Changes a draft or scheduled Post. Fields left out keep their values. The Post is first locked as a
 * draft in one statement that also checks no Delivery has started, so an alarm firing meanwhile can't
 * claim a Delivery this edit is replacing. Throws PostRejectedError.
 */
export async function updatePost(env: Env, postId: PostId, patch: Partial<PostInput>): Promise<PostDetail> {
  const now = Date.now();
  const db = env.DB;
  const current = await readPostDetail(db, postId);
  if (!current) throw new PostRejectedError("not_found", "No such post.");
  const { post } = current;
  if (post.status !== "draft" && post.status !== "scheduled") throw new PostRejectedError("conflict", "This post has started publishing, so it can't be changed.");
  if (!isPlainObject(patch)) throw new PostRejectedError("validation", "Send the changes as a JSON object.");

  const merged: PostInput = {
    text: patch.text ?? post.text,
    textByProvider: patch.textByProvider ?? post.textByProvider,
    optionsByProvider: patch.optionsByProvider ?? post.optionsByProvider,
    accountIds: patch.accountIds ?? current.deliveries.map((d) => d.accountId),
    mediaIds: patch.mediaIds ?? post.mediaIds,
    schedule: patch.schedule ?? (post.status === "scheduled" && post.scheduledAt !== null ? { kind: "at", at: Math.max(post.scheduledAt, now) } : { kind: "draft" }),
  };
  const checked = await checkPostInput(env, merged, now);

  const locked = await db
    .prepare(
      `UPDATE posts SET status = 'draft', updated_at = ? WHERE id = ? AND status IN ('draft', 'scheduled')
       AND NOT EXISTS (SELECT 1 FROM deliveries WHERE post_id = ? AND status <> 'pending')`,
    )
    .bind(now, postId, postId)
    .run();
  if (!locked.meta.changes) throw new PostRejectedError("conflict", "This post has started publishing, so it can't be changed.");

  const oldDeliveryIds = await listDeliveryIds(db, postId);
  const { plan, statements, deliveryIdsToArm } = buildSaveStatements(env, postId, checked, now);
  await db.batch([
    db.prepare("DELETE FROM deliveries WHERE post_id = ?").bind(postId),
    db
      .prepare("UPDATE posts SET text = ?, text_by_provider = ?, options_by_provider = ?, status = ?, scheduled_at = ?, updated_at = ? WHERE id = ?")
      .bind(checked.text, JSON.stringify(checked.textByProvider), JSON.stringify(checked.optionsByProvider), plan.status, plan.scheduledAt, now, postId),
    ...statements,
  ]);
  await Promise.all(oldDeliveryIds.map((id) => cancelDelivery(env, id).catch((error: unknown) => console.error(`Couldn't cancel delivery ${id}:`, error))));
  await armAll(env, deliveryIdsToArm, plan.runAt);
  return (await readPostDetail(db, postId))!;
}
