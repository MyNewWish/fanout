// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * The Activity log in D1: recording what a person or their AI client did, and listing a person's own
 * entries. Nothing else writes to the activity table.
 */
import type { MiddlewareHandler } from "hono";
import type { ActivityAction, ActivityEntry, ActivityOutcome, ActivityTargetKind, ActivityVia, Page } from "../../shared/api";
import type { ActivityEntryId, JsonObject } from "../../shared/domain";
import type { AppEnv } from "../http/app-env";

/** How long entries are kept before the cron deletes them. */
export const ACTIVITY_RETENTION_MS = 90 * 86_400_000;

const PAGE_SIZE = 50;
/** User agents are cut to this many characters. */
const MAX_USER_AGENT_LENGTH = 200;

/** Who did an action and how it arrived: the same for every entry one request writes. */
export interface Actor {
  /** Lowercased. */
  email: string;
  via: ActivityVia;
  /** The OAuth client ID and name; null for the dashboard. */
  clientId: string | null;
  clientName: string | null;
  ip: string | null;
  country: string | null;
  userAgent: string | null;
}

/** What an action did, for record. */
export interface ActivityInput {
  action: ActivityAction;
  target?: { kind: ActivityTargetKind; id?: string; label?: string };
  detail?: JsonObject;
  /** Defaults to ok. */
  outcome?: ActivityOutcome;
  /** A short reason when the outcome is failed. */
  failure?: string;
}

/** An activity row as stored. */
interface ActivityRow {
  id: number;
  at: number;
  email: string;
  via: ActivityVia;
  client_id: string | null;
  client_name: string | null;
  action: ActivityAction;
  target_kind: ActivityTargetKind | null;
  target_id: string | null;
  target_label: string | null;
  detail: string | null;
  ip: string | null;
  country: string | null;
  user_agent: string | null;
  outcome: ActivityOutcome;
  failure: string | null;
}

/**
 * The actor for a request that came from a browser or an AI client: the IP, country and user agent come
 * from Cloudflare's request headers. For MCP, pass the OAuth client.
 */
export function buildActor(request: Request, email: string, client: { clientId: string; clientName: string | null } | null = null): Actor {
  const cf = (request as { cf?: { country?: unknown } }).cf;
  return {
    email: email.trim().toLowerCase(),
    via: client ? "mcp" : "dashboard",
    clientId: client?.clientId ?? null,
    clientName: client?.clientName ?? null,
    ip: request.headers.get("cf-connecting-ip"),
    country: typeof cf?.country === "string" ? cf.country : null,
    userAgent: request.headers.get("user-agent")?.slice(0, MAX_USER_AGENT_LENGTH) ?? null,
  };
}

/** Middleware for signed-in routes, after requireSession: sets `actor` from the session's email. */
export function attachActor(): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    c.set("actor", buildActor(c.req.raw, c.get("email")));
    await next();
  };
}

/**
 * Writes one Activity entry. Best-effort: a failed insert is logged and never fails the action that
 * called it, so call it after the action's own change has succeeded.
 */
export async function recordActivity(db: D1Database, actor: Actor, input: ActivityInput, now = Date.now()): Promise<void> {
  try {
    await db
      .prepare(
        `INSERT INTO activity (at, email, via, client_id, client_name, action, target_kind, target_id, target_label, detail, ip, country, user_agent, outcome, failure)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        now,
        actor.email,
        actor.via,
        actor.clientId,
        actor.clientName,
        input.action,
        input.target?.kind ?? null,
        input.target?.id ?? null,
        input.target?.label ?? null,
        input.detail ? JSON.stringify(input.detail) : null,
        actor.ip,
        actor.country,
        actor.userAgent,
        input.outcome ?? "ok",
        input.failure ?? null,
      )
      .run();
  } catch (error) {
    console.error("activity entry not recorded", input.action, error);
  }
}

function toActivityEntry(row: ActivityRow): ActivityEntry {
  return {
    id: String(row.id) as ActivityEntryId,
    at: row.at,
    via: row.via,
    clientId: row.client_id,
    clientName: row.client_name,
    action: row.action,
    targetKind: row.target_kind,
    targetId: row.target_id,
    targetLabel: row.target_label,
    detail: row.detail ? (JSON.parse(row.detail) as JsonObject) : null,
    ip: row.ip,
    country: row.country,
    userAgent: row.user_agent,
    outcome: row.outcome,
    failure: row.failure,
  };
}

/** One email's own entries, newest first, a page at a time; the cursor is opaque to callers. */
export async function listActivity(db: D1Database, email: string, cursor: string | undefined): Promise<Page<ActivityEntry>> {
  const beforeId = cursor ? Number(cursor) : Number.MAX_SAFE_INTEGER;
  const { results } = await db
    .prepare("SELECT * FROM activity WHERE email = ? AND id < ? ORDER BY id DESC LIMIT ?")
    .bind(email.toLowerCase(), Number.isFinite(beforeId) ? beforeId : Number.MAX_SAFE_INTEGER, PAGE_SIZE + 1)
    .all<ActivityRow>();
  const rows = results.slice(0, PAGE_SIZE);
  return { items: rows.map(toActivityEntry), nextCursor: results.length > PAGE_SIZE ? String(rows.at(-1)!.id) : null };
}

/** Deletes entries past the retention period; run from the cron, as one statement. */
export async function deleteOldActivity(db: D1Database, now: number): Promise<void> {
  await db.prepare("DELETE FROM activity WHERE at < ?").bind(now - ACTIVITY_RETENTION_MS).run();
}
