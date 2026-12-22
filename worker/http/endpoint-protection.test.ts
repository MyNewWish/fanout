// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

// Every endpoint's guard, through the Worker (seam 1): the session gate and the same-origin check on
// every /api route, read from the Worker's own route list so a new route is covered without editing
// this file, and the refusals of the connect callback.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AccountSummary } from "../../shared/api";
import { app } from "../app";
import worker from "../index";
import { createFakeContext } from "../testing/fake-env";
import { createFakeX } from "../testing/fake-x";
import { createPostingHarness, type PostingHarness } from "../testing/posting-harness";
import { ORIGIN, signIn } from "../testing/sign-in";

/** The /api routes anyone may call: the setup page, the session, and sign-out. */
const PUBLIC_API_ROUTES = ["GET /api/setup", "GET /api/session", "POST /api/session/sign-out"];
const SAFE_METHODS = ["GET", "HEAD", "OPTIONS"];

/** Every concrete /api route, as "METHOD /path", with each :param filled in. */
function listApiRoutes(): string[] {
  const routes = app.routes.filter((route) => route.method !== "ALL" && route.path.startsWith("/api/")).map((route) => `${route.method} ${route.path}`);
  return [...new Set(routes)];
}
const fillParams = (path: string) => path.replace(/:[A-Za-z]+/g, "x_1");
const signedInRoutes = listApiRoutes().filter((route) => !PUBLIC_API_ROUTES.includes(route));
const changingRoutes = listApiRoutes().filter((route) => !SAFE_METHODS.includes(route.split(" ")[0]!));

let world: PostingHarness;

beforeEach(async () => {
  world = await createPostingHarness();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function send(route: string, headers: Record<string, string>): Promise<Response> {
  const [method, path] = route.split(" ") as [string, string];
  const hasBody = !SAFE_METHODS.includes(method);
  return worker.fetch(new Request(`${ORIGIN}${fillParams(path)}`, { method, headers: { ...(hasBody ? { "content-type": "application/json" } : {}), ...headers }, body: hasBody ? "{}" : undefined }), world.env, createFakeContext());
}

describe("the /api routes", () => {
  it("finds the routes to check", () => {
    // Guards against the route list coming back empty, which would make the checks below pass vacuously.
    expect(signedInRoutes).toEqual(expect.arrayContaining(["GET /api/bootstrap", "POST /api/posts", "POST /api/mcp-consent", "DELETE /api/mcp-clients/:mcpClientId", "PUT /api/connectors/:connectorId/app"]));
  });

  it.each(signedInRoutes)("%s refuses a request without a session", async (route) => {
    const response = await send(route, { origin: ORIGIN });

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: { code: "unauthenticated" } });
  });

  it.each(changingRoutes)("%s refuses a signed-in request from another site, or with no origin", async (route) => {
    const { cookie } = await signIn(world.env, world.network, { provider: "github", email: "owner@example.com" });

    const foreign = await send(route, { cookie, origin: "https://evil.example" });
    const missing = await send(route, { cookie });

    expect([foreign.status, missing.status]).toEqual([403, 403]);
    expect(await foreign.json()).toMatchObject({ error: { code: "forbidden" } });
  });
});

describe("the connect callback", () => {
  const fakeX = createFakeX();

  beforeEach(async () => {
    fakeX.reset();
    for (const [route, handler] of Object.entries(fakeX.routes)) world.network.on(route, handler);
    await world.call("PUT", "/api/connectors/x/app", { values: { clientId: "Y2xpZW50LWlkLWZvci14", clientSecret: "client-secret" } });
  });

  async function startConnect(): Promise<string> {
    const { body } = await world.call<{ redirectUrl: string }>("POST", "/api/connectors/x/connect", {});
    return new URL(body.redirectUrl).searchParams.get("state") ?? "";
  }
  const accounts = async () => (await world.call<AccountSummary[]>("GET", "/api/accounts")).body;

  it("sends a browser without a session to sign in, and connects nothing", async () => {
    const state = await startConnect();

    const response = await worker.fetch(new Request(`${ORIGIN}/oauth/x/callback?code=auth-code&state=${state}`, { redirect: "manual" }), world.env, createFakeContext());

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/");
    expect(await accounts()).toEqual([]);
  });

  it("refuses a sign-in started more than 15 minutes ago", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const state = await startConnect();
    vi.setSystemTime(Date.now() + 16 * 60_000);

    const response = await world.call("GET", `/oauth/x/callback?code=auth-code&state=${state}`);

    expect(response.headers.get("location")).toBe(`/connectors/x?error=${encodeURIComponent("That sign-in expired. Try connecting again.")}`);
    expect(await accounts()).toEqual([]);
  });

  it("refuses a sign-in started for another Connector", async () => {
    const state = await startConnect();

    const response = await world.call("GET", `/oauth/tiktok/callback?code=auth-code&state=${state}`);

    expect(response.headers.get("location")).toBe(`/connectors/tiktok?error=${encodeURIComponent("That sign-in expired. Try connecting again.")}`);
    expect(await accounts()).toEqual([]);
  });

  it("refuses a sign-in another person started, then still works once for the one who did", async () => {
    world.env.ALLOWED_EMAILS = "owner@example.com, friend@example.com";
    const { cookie: friendCookie } = await signIn(world.env, world.network, { provider: "github", email: "friend@example.com" });
    const state = await startConnect();
    const callback = `/oauth/x/callback?code=auth-code&state=${state}`;

    const byFriend = await worker.fetch(new Request(`${ORIGIN}${callback}`, { headers: { cookie: friendCookie } }), world.env, createFakeContext());
    const accountsAfterFriend = await accounts();
    const byOwner = await world.call("GET", callback);
    const replay = await world.call("GET", callback);

    expect(byFriend.headers.get("location")).toBe(`/connectors/x?error=${encodeURIComponent("That sign-in expired. Try connecting again.")}`);
    expect(accountsAfterFriend).toEqual([]);
    expect(byOwner.headers.get("location")).toMatch(/^\/connectors\/x\?connected=/);
    expect(await accounts()).toHaveLength(1);
    expect(replay.headers.get("location")).toMatch(/^\/connectors\/x\?error=/);
  });

  it("refuses a sign-in saved before the upgrade, which doesn't say who started it", async () => {
    const state = await startConnect();
    await world.env.DB.prepare("UPDATE oauth_states SET data = json_remove(data, '$.email') WHERE state = ?").bind(state).run();

    const response = await world.call("GET", `/oauth/x/callback?code=auth-code&state=${state}`);

    expect(response.headers.get("location")).toBe(`/connectors/x?error=${encodeURIComponent("That sign-in expired. Try connecting again.")}`);
    expect(await accounts()).toEqual([]);
  });

  it("refuses a made-up sign-in", async () => {
    const response = await world.call("GET", "/oauth/x/callback?code=auth-code&state=made-up");

    expect(response.headers.get("location")).toMatch(/^\/connectors\/x\?error=/);
    expect(await accounts()).toEqual([]);
  });
});
