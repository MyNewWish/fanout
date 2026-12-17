// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/** Checks and saves a new Post, then arms one Delivery per Account. The dashboard and MCP both use it. */
import type { ApiErrorCode, PostDetail, PostInput } from "../../shared/api";
import { countText } from "../../shared/count-text";
import type { AccountId, DeliveryId, JsonObject, PostId, ProviderId } from "../../shared/domain";
import { findAccount } from "../accounts/account-store";
import type { Env } from "../env";
import { createId } from "../ids";
import type { AnyProvider } from "../provider";
import { findProvider } from "../providers/registry";
import { armDelivery } from "../scheduler/delivery-alarm";
import { addPostEvent, readPostDetail } from "./post-store";

/** Where a Post was written. */
export const POST_SOURCES = ["web", "mcp"] as const;
/** Where a Post was written. */
export type PostSource = (typeof POST_SOURCES)[number];

/** The most Accounts one Post may go to. */
const MAX_ACCOUNT_COUNT = 50;
/** No network takes more text than this; a guard against huge bodies. */
const MAX_TEXT_LENGTH = 100_000;

/** Why a Post was refused, in the API's terms. */
export class PostRejectedError extends Error {
  constructor(
    readonly code: Extract<ApiErrorCode, "validation" | "needs_reconnect" | "provider_app_missing">,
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
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Checks a Post against every chosen Account's Provider. Throws PostRejectedError. */
async function checkPostInput(env: Env, input: PostInput): Promise<CheckedPost> {
  if (!isPlainObject(input)) throw new PostRejectedError("validation", "Send the post as a JSON object.");
  const text = typeof input.text === "string" ? input.text.trim() : "";
  if (!text) throw new PostRejectedError("validation", "Write something to post.", "text");
  if (text.length > MAX_TEXT_LENGTH) throw new PostRejectedError("validation", "That text is far too long for any network.", "text");
  if (input.mediaIds?.length) throw new PostRejectedError("validation", "Media arrives in a later version.", "mediaIds");
  if (!isPlainObject(input.schedule) || input.schedule.kind !== "now") {
    throw new PostRejectedError("validation", "Only posting now is available in this version.", "schedule");
  }

  const accountIds = Array.isArray(input.accountIds) ? [...new Set(input.accountIds.filter((id): id is AccountId => typeof id === "string"))] : [];
  if (accountIds.length === 0) throw new PostRejectedError("validation", "Choose at least one account.", "accountIds");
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
    if (account.status === "needs_reconnect") throw new PostRejectedError("needs_reconnect", `Reconnect ${provider.name} · ${account.label} before posting to it.`, "accountIds");
    targets.push({ accountId, provider });
    if (checkedProviders.has(provider.id)) continue;
    checkedProviders.add(provider.id);

    const parsed = provider.options.safeParse(rawOptions[provider.id] ?? {});
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      throw new PostRejectedError("validation", `${provider.name}: ${issue?.message ?? "these options aren't valid."}`, `optionsByProvider.${provider.id}.${issue?.path.join(".") ?? ""}`);
    }
    optionsByProvider[provider.id] = parsed.data as JsonObject;

    const providerText = textByProvider[provider.id]?.trim() || text;
    const length = countText(providerText, provider.content.charCount);
    const textField = textByProvider[provider.id] ? `textByProvider.${provider.id}` : "text";
    if (length > provider.content.maxChars) {
      throw new PostRejectedError("validation", `${provider.name} allows ${provider.content.maxChars.toLocaleString("en")} characters; this is ${length.toLocaleString("en")}.`, textField);
    }
    const problem = provider.validatePost?.({ text: providerText, media: [], options: parsed.data })[0];
    if (problem) throw new PostRejectedError("validation", problem.startsWith(provider.name) ? problem : `${provider.name}: ${problem}`, textField);
  }
  return { text, textByProvider, optionsByProvider, targets };
}

/** Saves a Post to publish now and starts its Deliveries. Throws PostRejectedError. */
export async function createPost(env: Env, input: PostInput, source: PostSource): Promise<PostDetail> {
  const checked = await checkPostInput(env, input);
  const now = Date.now();
  const postId = createId<PostId>("post");
  const deliveryIds = checked.targets.map(() => createId<DeliveryId>("del"));
  const db = env.DB;
  await db.batch([
    db
      .prepare(
        `INSERT INTO posts (id, text, text_by_provider, options_by_provider, media_ids, status, scheduled_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, '[]', 'publishing', NULL, ?, ?)`,
      )
      .bind(postId, checked.text, JSON.stringify(checked.textByProvider), JSON.stringify(checked.optionsByProvider), now, now),
    ...checked.targets.map(({ accountId, provider }, position) =>
      db
        .prepare(
          `INSERT INTO deliveries (id, post_id, account_id, provider_id, position, status, attempt_count, auto_retry_count, run_at, state, updated_at)
           VALUES (?, ?, ?, ?, ?, 'pending', 0, 0, ?, '{}', ?)`,
        )
        .bind(deliveryIds[position], postId, accountId, provider.id, position, now, now),
    ),
    addPostEvent(db, { postId, deliveryId: null, type: "created", message: source === "mcp" ? "Created from an MCP client" : "Created from the web app", at: now }),
    addPostEvent(db, { postId, deliveryId: null, type: "publishing", message: "Started posting", at: now }),
  ]);
  for (const deliveryId of deliveryIds) {
    try {
      await armDelivery(env, deliveryId, now);
    } catch (error) {
      // The Post is saved; the cron re-arms Deliveries whose alarm is missing.
      console.error(`Couldn't arm delivery ${deliveryId}:`, error);
    }
  }
  return (await readPostDetail(db, postId))!;
}
