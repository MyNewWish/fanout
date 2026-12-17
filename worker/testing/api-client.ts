// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/** Calls the Worker as the signed-in owner, as the dashboard does. */
import type { Env } from "../env";
import worker from "../index";
import { createFakeContext } from "./fake-env";
import type { FakeNetwork } from "./fake-network";
import { ORIGIN, signIn, withGitHubSignIn } from "./sign-in";

/** Sends one request; JSON bodies are encoded for you. */
export type ApiCaller = <T = unknown>(method: string, path: string, body?: unknown) => Promise<{ status: number; body: T }>;

/** Signs the owner in (GitHub) and returns a caller carrying the session cookie and this origin. */
export async function createSignedInCaller(env: Env, network: FakeNetwork): Promise<ApiCaller> {
  withGitHubSignIn(env);
  const { cookie } = await signIn(env, network, { provider: "github", email: "owner@example.com" });
  return async <T>(method: string, path: string, body?: unknown) => {
    const headers: Record<string, string> = { cookie, origin: ORIGIN };
    if (body !== undefined) headers["content-type"] = "application/json";
    const request = new Request(`${ORIGIN}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const response = await worker.fetch(request, env, createFakeContext());
    const text = await response.text();
    return { status: response.status, body: (text ? JSON.parse(text) : null) as T };
  };
}
