// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * The daily limits on registering AI clients. MCP needs that endpoint open to anyone, and each registration
 * writes to KV, whose Free plan allows 1,000 writes a day: without a limit, a stranger could use them up and
 * stop approved clients from renewing their tokens. https://developers.cloudflare.com/kv/platform/limits/
 */
import type { Millis } from "../../shared/domain";
import { signText } from "../crypto";
import { ensureMigrated, OldDatabaseError } from "../db/migrate";
import type { Env } from "../env";
import { REGISTER_PATH } from "./oauth-server";

const DAY_MS = 86_400_000;
/** Registrations one address may make a day; setting up a client takes one or two. */
const MAX_COUNT_PER_ADDRESS = 10;
/** Registrations the whole instance accepts a day: about a tenth of KV's free writes. */
const MAX_COUNT_PER_INSTANCE = 100;
/** How long counters are kept: long enough that today's is never deleted. */
const COUNTER_RETENTION_MS = 2 * DAY_MS;
/** The counter of all registrations together. */
const INSTANCE_COUNTER = "instance";

interface CounterRow {
  counter: string;
  registration_count: number;
}

/** An address as it is counted: IPv6 by its /64, since one person usually has a whole one. */
function toAddressGroup(address: string): string {
  if (!address.includes(":")) return address;
  const [head = "", tail] = address.toLowerCase().split("::");
  const headParts = head ? head.split(":") : [];
  const tailParts = tail ? tail.split(":") : [];
  // "::" stands for as many zero groups as bring the address to 8.
  const zeros = tail === undefined ? [] : Array<string>(Math.max(0, 8 - headParts.length - tailParts.length)).fill("0");
  return [...headParts, ...zeros, ...tailParts]
    .slice(0, 4)
    .map((part) => part.replace(/^0+(?=.)/, ""))
    .join(":");
}

/** A refusal as OAuth words it, readable by clients that run in a browser, like the library's own answers. */
function refuse(request: Request, status: 429 | 503, description: string, headers: Record<string, string> = {}): Response {
  const response = Response.json({ error: "temporarily_unavailable", error_description: description }, { status, headers: { "cache-control": "no-store", ...headers } });
  const origin = request.headers.get("origin");
  if (origin) {
    response.headers.set("access-control-allow-origin", origin);
    response.headers.set("access-control-allow-methods", "*");
    response.headers.set("access-control-allow-headers", "Authorization, *");
    response.headers.set("access-control-max-age", "86400");
    response.headers.set("access-control-expose-headers", "WWW-Authenticate, Retry-After");
    response.headers.set("vary", "Origin");
  }
  return response;
}

/** Counts a request to register an AI client; a Response when it is refused, null for every other request. */
export async function limitRegistration(request: Request, env: Env): Promise<Response | null> {
  if (request.method !== "POST" || new URL(request.url).pathname !== REGISTER_PATH) return null;
  // Nobody can sign in to approve a client until both are set.
  if (!env.DB || !env.ENCRYPTION_KEY) return refuse(request, 503, "This Fanout isn't set up yet.");
  try {
    const now = Date.now();
    const dayStartsAt = Math.floor(now / DAY_MS) * DAY_MS;
    if (await countRegistration(env, request.headers.get("cf-connecting-ip"), dayStartsAt)) return null;
    const secondsLeft = Math.ceil((dayStartsAt + DAY_MS - now) / 1000);
    return refuse(request, 429, "Too many AI clients registered with this Fanout today. Try again tomorrow (UTC).", { "retry-after": String(secondsLeft) });
  } catch (error) {
    // This runs before the app and its error handler. Uncounted, a registration mustn't go through.
    console.error("Counting an AI client registration failed:", error);
    return refuse(request, 503, error instanceof OldDatabaseError ? error.message : "Fanout couldn't register the client. Try again later.");
  }
}

/** Adds one to the day's counters; whether the registration is within both limits. */
async function countRegistration(env: Env, address: string | null, dayStartsAt: Millis): Promise<boolean> {
  await ensureMigrated(env.DB);
  const maxCountByCounter = new Map([[INSTANCE_COUNTER, MAX_COUNT_PER_INSTANCE]]);
  if (address) maxCountByCounter.set(await signText(env.ENCRYPTION_KEY, "registration-address", toAddressGroup(address)), MAX_COUNT_PER_ADDRESS);

  // Read before writing, so refusing a flood costs no writes.
  const counters = [...maxCountByCounter.keys()];
  const { results: current } = await env.DB.prepare("SELECT counter, registration_count FROM client_registrations WHERE day_starts_at = ? AND counter IN (SELECT value FROM json_each(?))")
    .bind(dayStartsAt, JSON.stringify(counters))
    .all<CounterRow>();
  if (current.some((row) => row.registration_count >= maxCountByCounter.get(row.counter)!)) return false;

  const counted = await env.DB.batch<CounterRow>(
    counters.map((counter) =>
      env.DB
        .prepare(
          `INSERT INTO client_registrations (day_starts_at, counter, registration_count) VALUES (?, ?, 1)
           ON CONFLICT (day_starts_at, counter) DO UPDATE SET registration_count = registration_count + 1
           RETURNING counter, registration_count`,
        )
        .bind(dayStartsAt, counter),
    ),
  );
  const rows = counted.flatMap((result) => result.results);
  // Exactly one request brings the count to the limit, so this is logged once a day.
  if (rows.some((row) => row.counter === INSTANCE_COUNTER && row.registration_count === MAX_COUNT_PER_INSTANCE)) {
    console.warn(`AI client registration reached its limit of ${MAX_COUNT_PER_INSTANCE} a day; new clients are refused until tomorrow (UTC). Approved clients aren't affected.`);
  }
  // Requests that arrived together all passed the read above; the counts tell which came too late.
  return rows.every((row) => row.registration_count <= maxCountByCounter.get(row.counter)!);
}

/** Forgets counters older than two days; run from the cron. */
export async function deleteOldRegistrationCounts(db: D1Database, now: Millis): Promise<void> {
  await db.prepare("DELETE FROM client_registrations WHERE day_starts_at < ?").bind(now - COUNTER_RETENTION_MS).run();
}
