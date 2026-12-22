// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

// The daily limit on AI client registration, which anyone may call, through the Worker (seam 1).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker from "../index";
import { createFakeContext } from "../testing/fake-env";
import { createPostingHarness, type PostingHarness } from "../testing/posting-harness";
import { ORIGIN, readKeptCookies, signIn } from "../testing/sign-in";
import { createPkceChallenge, createRandomToken } from "../crypto";

const REDIRECT_URI = "http://127.0.0.1:43210/callback";
const NOON = Date.UTC(2026, 11, 22, 12);
const HOUR_MS = 3_600_000;

let world: PostingHarness;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOON });
  world = await createPostingHarness();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function send(path: string, init: RequestInit = {}): Promise<Response> {
  return worker.fetch(new Request(`${ORIGIN}${path}`, init), world.env, createFakeContext());
}

/** Registers a client from an address; none stands for a request without Cloudflare's address header. */
function register(address: string | null, headers: Record<string, string> = {}): Promise<Response> {
  return send("/oauth/register", {
    method: "POST",
    headers: { "content-type": "application/json", ...(address ? { "cf-connecting-ip": address } : {}), ...headers },
    body: JSON.stringify({ client_name: "Claude", redirect_uris: [REDIRECT_URI], token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"] }),
  });
}

/** Registers `count` clients and returns the statuses seen. */
async function registerMany(count: number, readAddress: (index: number) => string | null): Promise<number[]> {
  const statuses = [];
  for (let i = 0; i < count; i++) statuses.push((await register(readAddress(i))).status);
  return [...new Set(statuses)];
}

describe("registering AI clients", () => {
  it("allows 10 a day from one address, then says when to try again", async () => {
    const allowed = await registerMany(10, () => "198.51.100.1");

    const refused = await register("198.51.100.1", { origin: "https://client.example" });
    const other = await register("198.51.100.2");

    expect(allowed).toEqual([201]);
    expect(refused.status).toBe(429);
    expect(refused.headers.get("retry-after")).toBe(String(12 * 3600));
    // A client that runs in a browser can read the refusal.
    expect(refused.headers.get("access-control-allow-origin")).toBe("https://client.example");
    expect(refused.headers.get("access-control-expose-headers")).toContain("Retry-After");
    expect(await refused.json()).toEqual({ error: "temporarily_unavailable", error_description: expect.stringContaining("Try again tomorrow") });
    expect(other.status).toBe(201);
  });

  it("allows 100 a day for the whole instance, whichever addresses they come from, and logs it once", async () => {
    const warnings = vi.spyOn(console, "warn").mockImplementation(() => {});
    const allowed = await registerMany(100, (i) => `198.51.100.${i}`);

    const refused = await registerMany(3, (i) => `203.0.113.${i}`);

    expect(allowed).toEqual([201]);
    expect(refused).toEqual([429]);
    // Refusing wrote nothing: neither a higher count nor counters for the new addresses.
    expect(world.env.DB.rows("SELECT registration_count FROM client_registrations WHERE counter = 'instance'")).toEqual([{ registration_count: 100 }]);
    expect(world.env.DB.rows("SELECT COUNT(*) AS row_count FROM client_registrations")).toEqual([{ row_count: 101 }]);
    expect(warnings.mock.calls.flat().filter((line) => String(line).includes("AI client registration"))).toHaveLength(1);
  });

  it("writes nothing when it refuses", async () => {
    await registerMany(10, () => "198.51.100.1");
    const before = world.env.DB.rows("SELECT * FROM client_registrations ORDER BY counter");
    const kvWrites = vi.spyOn(world.env.OAUTH_KV, "put");

    await registerMany(5, () => "198.51.100.1");

    expect(world.env.DB.rows("SELECT * FROM client_registrations ORDER BY counter")).toEqual(before);
    expect(kvWrites).not.toHaveBeenCalled();
  });

  it("refuses the ones too many when they all arrive together", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    // Without an address there is no HMAC to wait for, so every request reads the count before any adds to it.
    const responses = await Promise.all(Array.from({ length: 115 }, () => register(null)));

    expect(responses.filter((response) => response.status === 201)).toHaveLength(100);
  });

  it.each([
    ["written in full and shortened", "2001:db8:1:2:aaaa:bbbb:cccc:dddd", "2001:0DB8:1:2::1"],
    ["with zeros left out of the network part", "2001:db8::1", "2001:db8:0:0:ffff::"],
  ])("counts IPv6 addresses of one /64 together: %s", async (_case, first, second) => {
    await registerMany(10, () => first);

    expect((await register(second)).status).toBe(429);
    expect((await register("2001:db8:1:3::1")).status).toBe(201);
  });

  it("counts a request without an address only for the instance", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});

    expect(await registerMany(100, () => null)).toEqual([201]);
    expect((await register(null)).status).toBe(429);
  });

  it("counts requests that aren't valid registrations too", async () => {
    for (let i = 0; i < 10; i++) await send("/oauth/register", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "198.51.100.1" }, body: "{}" });

    expect((await register("198.51.100.1")).status).toBe(429);
  });

  it("starts again on the next UTC day", async () => {
    await registerMany(10, () => "198.51.100.1");
    vi.setSystemTime(NOON + 12 * HOUR_MS - 1);
    const lastMoment = await register("198.51.100.1");
    vi.setSystemTime(NOON + 12 * HOUR_MS);

    expect(lastMoment.status).toBe(429);
    expect((await register("198.51.100.1")).status).toBe(201);
  });

  it("forgets old counts from the cron, but not today's", async () => {
    await register("198.51.100.1");
    vi.setSystemTime(NOON + 72 * HOUR_MS);
    await registerMany(10, () => "198.51.100.1");

    await worker.scheduled({ cron: "*/15 * * * *", scheduledTime: Date.now() } as unknown as ScheduledController, world.env);

    expect(world.env.DB.rows("SELECT DISTINCT day_starts_at FROM client_registrations")).toEqual([{ day_starts_at: Date.UTC(2026, 11, 25) }]);
    expect((await register("198.51.100.1")).status).toBe(429);
  });

  it("stores an address only as a hash that depends on ENCRYPTION_KEY", async () => {
    await register("198.51.100.1");
    Object.assign(world.env, { ENCRYPTION_KEY: "another-key-another-key-another-key-1234" });
    await register("198.51.100.1");

    const counters = world.env.DB.rows<{ counter: string }>("SELECT counter FROM client_registrations WHERE counter <> 'instance'").map((row) => row.counter);

    expect(counters).toHaveLength(2);
    expect(counters.join()).not.toContain("198.51");
  });

  it("is refused until ENCRYPTION_KEY is set", async () => {
    Object.assign(world.env, { ENCRYPTION_KEY: undefined });
    const kvWrites = vi.spyOn(world.env.OAUTH_KV, "put");

    const response = await register("198.51.100.1");

    expect(response.status).toBe(503);
    expect(kvWrites).not.toHaveBeenCalled();
  });

  it("is refused, storing no client, when the count can't be read", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const kvWrites = vi.spyOn(world.env.OAUTH_KV, "put");
    world.env.DB.failNext = /client_registrations/;

    const response = await register("198.51.100.1");

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: "temporarily_unavailable" });
    expect(kvWrites).not.toHaveBeenCalled();
    expect(errors).toHaveBeenCalled();
  });
});

describe("once registration is over its limit", () => {
  const CLIENT_METADATA_URL = "https://client.example/oauth/client.json";

  /** Has the owner approve a client, and exchanges its code. */
  async function approve(clientId: string): Promise<Response> {
    const { cookie } = await signIn(world.env, world.network, { provider: "github", email: "owner@example.com" });
    const verifier = createRandomToken();
    const query = new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: REDIRECT_URI, code_challenge: await createPkceChallenge(verifier), code_challenge_method: "S256", resource: `${ORIGIN}/mcp` });
    const authorize = await send(`/authorize?${query}`, { headers: { cookie } });
    const handle = new URL(authorize.headers.get("location")!, ORIGIN).searchParams.get("handle");
    const consent = await send("/api/mcp-consent", {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN, cookie: `${cookie}; ${readKeptCookies(authorize)}` },
      body: JSON.stringify({ handle, decision: "approve" }),
    });
    const { redirectTo } = (await consent.json()) as { redirectTo: string };
    return requestToken({ grant_type: "authorization_code", code: new URL(redirectTo).searchParams.get("code")!, redirect_uri: REDIRECT_URI, client_id: clientId, code_verifier: verifier });
  }

  function requestToken(params: Record<string, string>): Promise<Response> {
    return send("/oauth/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ ...params, resource: `${ORIGIN}/mcp` }) });
  }

  it("still renews an approved client's token", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { client_id: clientId } = (await (await register("198.51.100.1")).json()) as { client_id: string };
    const { refresh_token: refreshToken } = (await (await approve(clientId)).json()) as { refresh_token: string };
    await registerMany(100, () => null);

    const renewed = await requestToken({ grant_type: "refresh_token", refresh_token: refreshToken, client_id: clientId });

    expect((await register(null)).status).toBe(429);
    expect(renewed.status).toBe(200);
  });

  it("still approves a client that identifies itself by a metadata document", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("Cloudflare", { compatibilityFlags: { global_fetch_strictly_public: true } });
    world.network.on(`GET ${CLIENT_METADATA_URL}`, () =>
      Response.json({ client_id: CLIENT_METADATA_URL, client_name: "Claude", redirect_uris: [REDIRECT_URI], token_endpoint_auth_method: "none" }),
    );
    await registerMany(100, () => null);

    const token = await approve(CLIENT_METADATA_URL);

    expect((await register(null)).status).toBe(429);
    expect(token.status).toBe(200);
  });
});
