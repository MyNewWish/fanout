// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/** An AI client's side of connecting to Fanout, through the Worker: register, be approved, get tokens, call /mcp. */
import { createPkceChallenge, createRandomToken } from "../crypto";
import type { Env } from "../env";
import worker from "../index";
import { createFakeContext } from "./fake-env";
import type { FakeNetwork } from "./fake-network";
import { ORIGIN, readKeptCookies, signIn } from "./sign-in";

/** Where the client's callback listens. */
export const CLIENT_REDIRECT_URI = "http://127.0.0.1:33418/callback";

function send(env: Env, path: string, init: RequestInit = {}): Promise<Response> {
  return worker.fetch(new Request(`${ORIGIN}${path}`, init), env, createFakeContext());
}

/** Registers a client and returns its ID. */
export async function registerMcpClient(env: Env, name = "Claude"): Promise<string> {
  const registration = await send(env, "/oauth/register", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ client_name: name, redirect_uris: [CLIENT_REDIRECT_URI], token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"] }),
  });
  return ((await registration.json()) as { client_id: string }).client_id;
}

/** Asks the token endpoint for tokens. */
export function requestMcpToken(env: Env, params: Record<string, string>): Promise<Response> {
  return send(env, "/oauth/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ ...params, resource: `${ORIGIN}/mcp` }) });
}

/** Signs a person in and has them press Allow; `buildTokenRequest` is what the client then sends for its tokens. */
export async function consentToMcpClient(env: Env, network: FakeNetwork, clientId: string, email = "owner@example.com") {
  const verifier = createRandomToken();
  const query = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: CLIENT_REDIRECT_URI,
    code_challenge: await createPkceChallenge(verifier),
    code_challenge_method: "S256",
    state: "st4te",
    resource: `${ORIGIN}/mcp`,
  });
  const { cookie } = await signIn(env, network, { provider: "github", email });
  const authorize = await send(env, `/authorize?${query}`, { headers: { cookie } });
  const consent = await send(env, "/api/mcp-consent", {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN, cookie: `${cookie}; ${readKeptCookies(authorize)}` },
    body: JSON.stringify({ handle: new URL(authorize.headers.get("location")!, ORIGIN).searchParams.get("handle"), decision: "approve" }),
  });
  const buildTokenRequest = (code: string) => ({ grant_type: "authorization_code", code, redirect_uri: CLIENT_REDIRECT_URI, client_id: clientId, code_verifier: verifier });
  return { cookie, consent, buildTokenRequest };
}

/** Has a person approve a client in the dashboard, and exchanges its code for tokens. */
export async function approveMcpClient(env: Env, network: FakeNetwork, clientId: string, email?: string) {
  const { cookie, consent, buildTokenRequest } = await consentToMcpClient(env, network, clientId, email);
  const { redirectTo } = (await consent.json()) as { redirectTo: string };
  const response = await requestMcpToken(env, buildTokenRequest(new URL(redirectTo).searchParams.get("code")!));
  const tokens = (await response.json()) as { access_token: string; refresh_token: string };
  return { cookie, redirectTo, tokenStatus: response.status, accessToken: tokens.access_token, refreshToken: tokens.refresh_token };
}

/** Calls /mcp with a token, and returns the status. */
export async function callMcp(env: Env, accessToken: string): Promise<number> {
  const response = await send(env, "/mcp", {
    method: "POST",
    headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } } }),
  });
  return response.status;
}
