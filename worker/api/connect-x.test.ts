// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

// Saving a Connector App, connecting through the network's sign-in, and posting with it: X (spec, seam 1).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AccountSummary, ApiError, PostDetail, ConnectorDetail, ConnectorSummary } from "../../shared/api";
import { createFakeX, X_CREATE_POST } from "../testing/fake-x";
import { createPostingHarness, type PostingHarness } from "../testing/posting-harness";
import { ORIGIN } from "../testing/sign-in";

const APP = { clientId: "Y2xpZW50LWlkLWZvci14", clientSecret: "client-secret" };

let world: PostingHarness;
const fakeX = createFakeX();

beforeEach(async () => {
  world = await createPostingHarness();
  fakeX.reset();
  for (const [route, handler] of Object.entries(fakeX.routes)) world.network.on(route, handler);
});
afterEach(() => vi.unstubAllGlobals());

/** Starts connecting and follows X's sign-in back to the callback, as the browser would. */
async function signInWithX(): Promise<{ status: number; location: string | null }> {
  const { body } = await world.call<{ redirectUrl: string }>("POST", "/api/connectors/x/connect", {});
  const authorize = new URL(body.redirectUrl);
  const state = authorize.searchParams.get("state");
  const callback = await world.call("GET", `/oauth/x/callback?code=auth-code&state=${state}`);
  return { status: callback.status, location: callback.headers.get("location") };
}

describe("the X Connector App", () => {
  it("is needed before connecting", async () => {
    const { status, body } = await world.call<ApiError>("POST", "/api/connectors/x/connect", {});

    expect(status).toBe(409);
    expect(body.error.code).toBe("connector_app_missing");
  });

  it("is saved without ever sending the secret back, and keeps the secret when left empty", async () => {
    const saved = await world.call<ConnectorDetail>("PUT", "/api/connectors/x/app", { values: APP });
    const resaved = await world.call<ConnectorDetail>("PUT", "/api/connectors/x/app", { values: { clientId: APP.clientId, clientSecret: "" } });
    const grid = await world.call<ConnectorSummary[]>("GET", "/api/connectors");

    expect(saved.body).toMatchObject({ appValues: { clientId: APP.clientId }, savedSecretKeys: ["clientSecret"], isAppConfigured: true, callbackUrl: `${ORIGIN}/oauth/x/callback` });
    expect(JSON.stringify(saved.body)).not.toContain(APP.clientSecret);
    expect(resaved.body.savedSecretKeys).toEqual(["clientSecret"]);
    expect(grid.body.find((p) => p.id === "x")?.isAppConfigured).toBe(true);
  });

  it("refuses an app without its secret", async () => {
    const { status, body } = await world.call<ApiError>("PUT", "/api/connectors/x/app", { values: { clientId: APP.clientId } });

    expect(status).toBe(400);
    expect(body.error.field).toBe("values.clientSecret");
  });
});

describe("connecting through X's sign-in", () => {
  beforeEach(async () => {
    await world.call("PUT", "/api/connectors/x/app", { values: APP });
  });

  it("sends the browser to X with PKCE and connects the account it comes back with", async () => {
    const { body } = await world.call<{ redirectUrl: string }>("POST", "/api/connectors/x/connect", {});
    const authorize = new URL(body.redirectUrl);
    const callback = await world.call("GET", `/oauth/x/callback?code=auth-code&state=${authorize.searchParams.get("state")}`);
    const accounts = (await world.call<AccountSummary[]>("GET", "/api/accounts")).body;

    expect(authorize.searchParams.get("redirect_uri")).toBe(`${ORIGIN}/oauth/x/callback`);
    expect(authorize.searchParams.get("code_challenge")).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(callback.status).toBe(302);
    expect(callback.headers.get("location")).toBe("/connectors/x?connected=ryeandco");
    expect(accounts).toEqual([expect.objectContaining({ connectorId: "x", label: "ryeandco", status: "active", reconnectInDays: null })]);
  });

  it("accepts each sign-in once", async () => {
    const { body } = await world.call<{ redirectUrl: string }>("POST", "/api/connectors/x/connect", {});
    const state = new URL(body.redirectUrl).searchParams.get("state");
    await world.call("GET", `/oauth/x/callback?code=auth-code&state=${state}`);

    const replay = await world.call("GET", `/oauth/x/callback?code=auth-code&state=${state}`);

    expect(replay.headers.get("location")).toMatch(/^\/connectors\/x\?error=/);
  });

  it("says so when the user cancels on X", async () => {
    const { body } = await world.call<{ redirectUrl: string }>("POST", "/api/connectors/x/connect", {});
    const state = new URL(body.redirectUrl).searchParams.get("state");

    const cancelled = await world.call("GET", `/oauth/x/callback?error=access_denied&state=${state}`);

    expect(decodeURIComponent(cancelled.headers.get("location") ?? "")).toContain("X said: access_denied");
  });

  it("posts with the connected account, once", async () => {
    await signInWithX();
    const [account] = (await world.call<AccountSummary[]>("GET", "/api/accounts")).body;

    const { body } = await world.call<PostDetail>("POST", "/api/posts", { text: "Rye is back", accountIds: [account!.id], schedule: { kind: "now" } });
    await world.env.DELIVERY.runAlarms();
    const detail = await world.readPost(body.post.id);

    expect(detail.deliveries[0]).toMatchObject({ status: "published", url: `https://x.com/ryeandco/status/${fakeX.posts[0]?.id}` });
    expect(world.network.requests.filter((r) => `${r.method} ${r.url.origin}${r.url.pathname}` === X_CREATE_POST)).toHaveLength(1);
  });
});
