// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

// Sign-in, sessions, the allowlist and the public setup page, through the Worker (spec, seam 1).
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";
import type { SetupState, SignInProvider } from "../../shared/api";
import type { Env } from "../env";
import worker from "../index";
import { createFakeContext, createFakeEnv, type FakeEnv } from "../testing/fake-env";
import { createFakeNetwork, type FakeNetwork } from "../testing/fake-network";
import { ORIGIN, readKeptCookies, signIn, withGitHubSignIn, withGoogleSignIn } from "../testing/sign-in";

let network: FakeNetwork;

beforeEach(() => {
  network = createFakeNetwork();
  vi.stubGlobal("fetch", network.fetch);
});
afterEach(() => vi.unstubAllGlobals());

function request(path: string, init: RequestInit = {}): Request {
  return new Request(`${ORIGIN}${path}`, { redirect: "manual", ...init });
}

describe("the public setup page", () => {
  it("says sign-in isn't set up and gives the callback URLs when no sign-in app is configured", async () => {
    const response = await worker.fetch(request("/api/setup"), createFakeEnv(), createFakeContext());

    expect(await response.json()).toEqual({
      isSignInConfigured: false,
      signInProviders: [],
      configurationProblems: [expect.objectContaining({ variable: "AUTH_GITHUB_* or AUTH_GOOGLE_*", severity: "blocking" })],
      needsEncryptionKey: false,
      callbackUrls: { github: `${ORIGIN}/auth/github/callback`, google: `${ORIGIN}/auth/google/callback` },
    } satisfies SetupState);
  });

  it("reports sign-in configured once a GitHub app is set", async () => {
    const response = await worker.fetch(request("/api/setup"), withGitHubSignIn(createFakeEnv()), createFakeContext());

    expect(await response.json()).toMatchObject({ isSignInConfigured: true, signInProviders: ["github"] });
  });

  it("keeps sign-in off and names the missing secrets while the allowlist or encryption key is missing", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    env.ALLOWED_EMAILS = "";

    const setup = await worker.fetch(request("/api/setup"), env, createFakeContext());
    const start = await worker.fetch(request("/auth/github/start"), env, createFakeContext());

    expect(await setup.json()).toMatchObject({ isSignInConfigured: false, configurationProblems: [{ variable: "ALLOWED_EMAILS", severity: "blocking" }] });
    expect(start.headers.get("location")).toBe("/");
    expect(network.requests).toEqual([]);
  });
});

describe("signing in", () => {
  it("sends the browser to GitHub with a state and an S256 PKCE challenge", async () => {
    const response = await worker.fetch(request("/auth/github/start"), withGitHubSignIn(createFakeEnv()), createFakeContext());
    const location = new URL(response.headers.get("location") ?? "");

    expect(response.status).toBe(302);
    expect(location.origin + location.pathname).toBe("https://github.com/login/oauth/authorize");
    expect(location.searchParams.get("client_id")).toBe("gh-client");
    expect(location.searchParams.get("redirect_uri")).toBe(`${ORIGIN}/auth/github/callback`);
    expect(location.searchParams.get("scope")).toBe("read:user user:email");
    expect(location.searchParams.get("code_challenge_method")).toBe("S256");
    expect(location.searchParams.get("state")).toMatch(/^[\w-]{40,}$/);
  });

  it("admits a verified GitHub email on the allowlist, whatever its letter case", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    env.ALLOWED_EMAILS = "Owner@Example.com, friend@example.com";

    const { response, cookie } = await signIn(env, network, { provider: "github", email: "owner@example.COM" });
    const session = await worker.fetch(request("/api/session", { headers: { cookie } }), env, createFakeContext());

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/");
    expect(response.headers.get("set-cookie")).toMatch(/HttpOnly; Secure; SameSite=Lax/);
    expect(await session.json()).toEqual({ isSignedIn: true, email: "owner@example.com" });
  });

  it("admits a verified Google email on the allowlist", async () => {
    const env = withGoogleSignIn(createFakeEnv());

    const { cookie } = await signIn(env, network, { provider: "google", email: "owner@example.com" });
    const session = await worker.fetch(request("/api/session", { headers: { cookie } }), env, createFakeContext());

    expect(await session.json()).toEqual({ isSignedIn: true, email: "owner@example.com" });
  });

  it("refuses an email that isn't on the allowlist", async () => {
    const env = withGitHubSignIn(createFakeEnv());

    const { response } = await signIn(env, network, { provider: "github", email: "stranger@example.com" });

    expect(response.headers.get("location")).toBe("/sign-in?error=not_allowed");
    expect(readKeptCookies(response)).toBe("");
  });

  it("refuses an allowed email the sign-in provider hasn't verified", async () => {
    const env = withGoogleSignIn(createFakeEnv());

    const { response } = await signIn(env, network, { provider: "google", email: "owner@example.com", isVerified: false });

    expect(response.headers.get("location")).toBe("/sign-in?error=not_verified");
    expect(readKeptCookies(response)).toBe("");
  });

  it("uses each sign-in state once", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    const { state } = await signIn(env, network, { provider: "github", email: "owner@example.com" });

    const replay = await worker.fetch(request(`/auth/github/callback?code=again&state=${state}`), env, createFakeContext());

    expect(replay.headers.get("location")).toBe("/sign-in?error=expired");
    expect(replay.headers.get("set-cookie")).toBeNull();
  });

  it("returns to the page that asked for sign-in", async () => {
    const env = withGitHubSignIn(createFakeEnv());

    const local = await signIn(env, network, { provider: "github", email: "owner@example.com", returnTo: "/posts?status=failed" });

    expect(local.response.headers.get("location")).toBe("/posts?status=failed");
  });

  it.each(["https://evil.example", "//evil.example/x", "/\\evil.example", "/\t/evil.example", "/\n/evil.example", "/\r\\evil.example", "//["])("never returns to another site: %j", async (returnTo) => {
    const { response } = await signIn(withGitHubSignIn(createFakeEnv()), network, { provider: "github", email: "owner@example.com", returnTo });

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/");
  });
});

describe("a sign-in in progress", () => {
  let env: FakeEnv;
  beforeEach(() => {
    env = withGoogleSignIn(withGitHubSignIn(createFakeEnv()));
    network.on("POST https://github.com/login/oauth/access_token", () => Response.json({ access_token: "gh-token" }));
    network.on("GET https://api.github.com/user/emails", () => Response.json([{ email: "owner@example.com", verified: true }]));
  });
  afterEach(() => vi.useRealTimers());

  /** Starts a sign-in with GitHub; `cookie` is what the browser keeps while the person is away. */
  async function start(query = ""): Promise<{ state: string; cookie: string; setCookie: string }> {
    const response = await worker.fetch(request(`/auth/github/start${query}`), env, createFakeContext());
    const state = new URL(response.headers.get("location") ?? "").searchParams.get("state") ?? "";
    return { state, cookie: readKeptCookies(response), setCookie: response.headers.get("set-cookie") ?? "" };
  }

  function finish(state: string, cookie: string, provider: SignInProvider = "github"): Promise<Response> {
    return worker.fetch(request(`/auth/${provider}/callback?code=the-code&state=${state}`, { headers: { cookie } }), env, createFakeContext());
  }

  it("writes nothing to the database, however often it is started or a made-up one is finished", async () => {
    for (let i = 0; i < 20; i++) await start();
    await finish("made-up", "");
    await finish("", "");

    expect(env.DB.rows("SELECT * FROM oauth_states")).toEqual([]);
  });

  it("finishes in the browser that started it", async () => {
    const { state, cookie } = await start();

    const response = await finish(state, cookie);

    expect(response.headers.get("location")).toBe("/");
    expect(response.headers.get("set-cookie")).toContain("fanout_session=");
  });

  it("is refused in a browser that didn't start it", async () => {
    const { state } = await start();
    const other = await start();

    const withoutCookie = await finish(state, "");
    const inOtherBrowser = await finish(state, other.cookie);

    for (const response of [withoutCookie, inOtherBrowser]) {
      expect(response.headers.get("location")).toBe("/sign-in?error=expired");
      expect(response.headers.get("set-cookie") ?? "").not.toContain("fanout_session=");
    }
  });

  const CLEARED = /__Host-fanout_sign_in=; Max-Age=0; Path=\/; HttpOnly; Secure; SameSite=Lax/;

  it("is forgotten by the browser once it succeeds", async () => {
    const { state, cookie } = await start();

    const response = await finish(state, cookie);

    expect(response.headers.get("set-cookie")).toMatch(CLEARED);
  });

  it.each([
    ["the person cancels", "error=access_denied", "denied"],
    ["the provider sends no code", "", "denied"],
    ["the provider fails", "error=server_error", "failed"],
    ["the email isn't allowed", "code=the-code", "not_allowed"],
  ])("is forgotten by the browser when %s", async (_reason, query, error) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    env.ALLOWED_EMAILS = "someone-else@example.com";
    const { state, cookie } = await start();

    const response = await worker.fetch(request(`/auth/github/callback?state=${state}&${query}`, { headers: { cookie } }), env, createFakeContext());

    expect(response.headers.get("location")).toBe(`/sign-in?error=${error}`);
    expect(response.headers.get("set-cookie")).toMatch(CLEARED);
    expect(readKeptCookies(response)).toBe("");
  });

  it("works for the latest of two tabs, even after the older one came back and was refused", async () => {
    const older = await start();
    const latest = await start();

    const refused = await finish(older.state, latest.cookie);
    const finished = await finish(latest.state, latest.cookie);

    expect(refused.headers.get("location")).toBe("/sign-in?error=expired");
    // Clearing the cookie here would break the latest sign-in.
    expect(refused.headers.get("set-cookie")).toBeNull();
    expect(finished.headers.get("location")).toBe("/");
  });

  it("expires after 10 minutes, and is forgotten", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { state, cookie } = await start();
    vi.setSystemTime(Date.now() + 10 * 60_000);

    const response = await finish(state, cookie);

    expect(response.headers.get("location")).toBe("/sign-in?error=expired");
    expect(response.headers.get("set-cookie")).toMatch(CLEARED);
  });

  it("is refused when its cookie was changed", async () => {
    const { state, cookie } = await start();
    const middle = Math.floor(cookie.length / 2);
    const changed = `${cookie.slice(0, middle)}${cookie[middle] === "A" ? "B" : "A"}${cookie.slice(middle + 1)}`;

    const response = await finish(state, changed);

    expect(response.headers.get("location")).toBe("/sign-in?error=expired");
    expect(response.headers.get("set-cookie")).toMatch(CLEARED);
  });

  it("is refused at the other sign-in provider's callback", async () => {
    const { state, cookie } = await start();

    const response = await finish(state, cookie, "google");

    expect(response.headers.get("location")).toBe("/sign-in?error=expired");
    expect(network.requests).toEqual([]);
  });

  it("is kept out of reach of scripts, and says nothing readable", async () => {
    const { state, setCookie } = await start();

    expect(setCookie).toMatch(/^__Host-fanout_sign_in=[\w-]+; Max-Age=600; Path=\/; HttpOnly; Secure; SameSite=Lax$/);
    expect(setCookie).not.toContain(state);
  });

  it("still signs in when the page to return to is too long for a cookie", async () => {
    const { state, cookie } = await start(`?returnTo=/posts?search=${"a".repeat(5000)}`);

    const response = await finish(state, cookie);

    // Browsers drop a cookie whose name and value pass 4,096 bytes.
    expect(cookie.length).toBeLessThanOrEqual(4096);
    expect(response.headers.get("location")).toBe("/");
    expect(response.headers.get("set-cookie")).toContain("fanout_session=");
  });
});

describe("when GitHub or Google turns sign-in down", () => {
  let errors: MockInstance<typeof console.error>;
  beforeEach(() => {
    errors = vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => errors.mockRestore());

  /** Starts sign-in, then comes back to the callback with the query the provider added. */
  async function returnFromProvider(env: Env, provider: SignInProvider, query: string): Promise<Response> {
    const start = await worker.fetch(request(`/auth/${provider}/start`), env, createFakeContext());
    const state = new URL(start.headers.get("location") ?? "").searchParams.get("state") ?? "";
    return worker.fetch(request(`/auth/${provider}/callback?state=${state}&${query}`, { headers: { cookie: readKeptCookies(start) } }), env, createFakeContext());
  }

  /** Everything written to the error log, as one text. */
  function loggedText(): string {
    return errors.mock.calls.flat().map(String).join(" ");
  }

  it("says GitHub rejected the sign-in app when its secret is wrong, and logs GitHub's code but no secret", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    network.on("POST https://github.com/login/oauth/access_token", () =>
      Response.json({ error: "incorrect_client_credentials", error_description: "The client_id and/or client_secret passed are incorrect." }),
    );

    const response = await returnFromProvider(env, "github", "code=the-code");

    expect(response.headers.get("location")).toBe("/sign-in?error=app_rejected&provider=github");
    expect(loggedText()).toContain("incorrect_client_credentials");
    expect(loggedText()).not.toContain("gh-secret");
  });

  it("says Google rejected the sign-in app when its client is wrong, and logs Google's code but no secret", async () => {
    const env = withGoogleSignIn(createFakeEnv());
    network.on("POST https://oauth2.googleapis.com/token", () =>
      Response.json({ error: "invalid_client", error_description: "Unauthorized" }, { status: 401 }),
    );

    const response = await returnFromProvider(env, "google", "code=the-code");

    expect(response.headers.get("location")).toBe("/sign-in?error=app_rejected&provider=google");
    expect(loggedText()).toContain("invalid_client");
    expect(loggedText()).not.toContain("google-secret");
  });

  it("says the sign-in app was rejected when the provider sends back redirect_uri_mismatch, and logs the code", async () => {
    const env = withGitHubSignIn(createFakeEnv());

    const response = await returnFromProvider(env, "github", "error=redirect_uri_mismatch&error_description=The+redirect_uri+is+not+associated");

    expect(response.headers.get("location")).toBe("/sign-in?error=app_rejected&provider=github");
    expect(loggedText()).toContain("redirect_uri_mismatch");
    expect(network.requests).toEqual([]);
  });

  it("still says sign-in was cancelled when the person cancels on Google's page", async () => {
    const env = withGoogleSignIn(createFakeEnv());

    const response = await returnFromProvider(env, "google", "error=access_denied");

    expect(response.headers.get("location")).toBe("/sign-in?error=denied");
  });

  it.each(["temporarily_unavailable", "server_error"])("says to try again when the provider sends back %s", async (code) => {
    const env = withGoogleSignIn(createFakeEnv());

    const response = await returnFromProvider(env, "google", `error=${code}`);

    expect(response.headers.get("location")).toBe("/sign-in?error=failed");
  });

  it("still says to try again when GitHub can't be reached", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    network.on("POST https://github.com/login/oauth/access_token", () => {
      throw new TypeError("fetch failed");
    });

    const response = await returnFromProvider(env, "github", "code=the-code");

    expect(response.headers.get("location")).toBe("/sign-in?error=failed");
  });

  it("still says to try again when Google answers with a server error", async () => {
    const env = withGoogleSignIn(createFakeEnv());
    network.on("POST https://oauth2.googleapis.com/token", () => new Response("Service Unavailable", { status: 503 }));

    const response = await returnFromProvider(env, "google", "code=the-code");

    expect(response.headers.get("location")).toBe("/sign-in?error=failed");
  });
});

describe("sessions", () => {
  it("refuses signed-in routes without a session", async () => {
    const response = await worker.fetch(request("/api/bootstrap"), withGitHubSignIn(createFakeEnv()), createFakeContext());

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: { code: "unauthenticated" } });
  });

  it("serves signed-in routes with a session and records the instance URL", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    const { cookie } = await signIn(env, network, { provider: "github", email: "owner@example.com" });

    const response = await worker.fetch(request("/api/bootstrap", { headers: { cookie } }), env, createFakeContext());

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ user: { email: "owner@example.com" }, instanceUrl: ORIGIN });
  });

  it("ends the session on sign-out, so the same cookie stops working", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    const { cookie } = await signIn(env, network, { provider: "github", email: "owner@example.com" });

    const signOut = await worker.fetch(
      request("/api/session/sign-out", { method: "POST", headers: { cookie, origin: ORIGIN } }),
      env,
      createFakeContext(),
    );
    const after = await worker.fetch(request("/api/bootstrap", { headers: { cookie } }), env, createFakeContext());

    expect(signOut.status).toBe(204);
    expect(signOut.headers.get("set-cookie")).toMatch(/Max-Age=0/);
    expect(after.status).toBe(401);
  });

  it("locks a person out on their next request once their email leaves the allowlist", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    env.ALLOWED_EMAILS = "owner@example.com,friend@example.com";
    const { cookie } = await signIn(env, network, { provider: "github", email: "friend@example.com" });

    env.ALLOWED_EMAILS = "owner@example.com";
    const response = await worker.fetch(request("/api/bootstrap", { headers: { cookie } }), env, createFakeContext());
    env.ALLOWED_EMAILS = "owner@example.com,friend@example.com";
    const readded = await worker.fetch(request("/api/bootstrap", { headers: { cookie } }), env, createFakeContext());

    expect(response.status).toBe(401);
    expect(readded.status).toBe(401);
  });

  it("refuses a state-changing request from another origin, or with no origin at all", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    const { cookie } = await signIn(env, network, { provider: "github", email: "owner@example.com" });

    const foreign = await worker.fetch(
      request("/api/session/sign-out", { method: "POST", headers: { cookie, origin: "https://evil.example" } }),
      env,
      createFakeContext(),
    );
    const missing = await worker.fetch(request("/api/session/sign-out", { method: "POST", headers: { cookie } }), env, createFakeContext());
    const still = await worker.fetch(request("/api/session", { headers: { cookie } }), env, createFakeContext());

    expect(foreign.status).toBe(403);
    expect(missing.status).toBe(403);
    expect(await still.json()).toMatchObject({ isSignedIn: true });
  });
});
