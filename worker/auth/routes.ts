// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/** The browser side of sign-in: /auth/:signInProvider/start and /auth/:signInProvider/callback. */
import { Hono } from "hono";
import { SIGN_IN_PROVIDERS, type SignInProvider } from "../../shared/api";
import { buildActor, recordActivity } from "../activity/activity-log";
import { createPkceChallenge, createRandomToken } from "../crypto";
import type { AppEnv } from "../http/app-env";
import { recordInstanceUrl } from "../settings";
import { isEmailAllowed, readSetupState } from "./allowlist";
import { startSession } from "./sessions";
import { rememberSignIn, takeSignIn } from "./sign-in-state";
import { isAppRejectionCode, SIGN_IN_PROVIDER_CONFIGS, SignInProviderCodeError, SignInProviderError } from "./sign-in-providers";

/** Why sign-in was refused; the sign-in page explains each. */
type SignInError = "not_allowed" | "not_verified" | "expired" | "denied" | "failed" | "app_rejected";

/** Stands in for this site's origin when resolving a path; `.invalid` never names a real site. */
const LOCAL_BASE = "https://fanout.invalid";

/**
 * A path on this site to return to after sign-in; anything else becomes "/". Resolved as a browser would,
 * since browsers read "\\" as "/" and drop tabs and new lines: "/<tab>/evil.example" leaves the site.
 */
function toLocalPath(value: string | undefined): string {
  if (!value?.startsWith("/") || /[\u0000-\u001f\u007f]/.test(value)) return "/";
  return URL.canParse(value, LOCAL_BASE) && new URL(value, LOCAL_BASE).origin === LOCAL_BASE ? value : "/";
}

function isSignInProvider(value: string): value is SignInProvider {
  return (SIGN_IN_PROVIDERS as readonly string[]).includes(value);
}

/** The /auth routes. */
export const authRoutes = new Hono<AppEnv>();

authRoutes.get("/:signInProvider/start", async (c) => {
  const provider = c.req.param("signInProvider");
  const origin = new URL(c.req.url).origin;
  const setup = await readSetupState(c.env, origin);
  if (!isSignInProvider(provider) || !setup.isSignInConfigured || !setup.signInProviders.includes(provider)) return c.redirect("/", 302);

  const config = SIGN_IN_PROVIDER_CONFIGS[provider];
  const state = createRandomToken();
  const codeVerifier = createRandomToken();
  await rememberSignIn(c, { state, provider, codeVerifier, returnTo: toLocalPath(c.req.query("returnTo")) });

  const url = new URL(config.authorizeUrl);
  url.search = new URLSearchParams({
    client_id: config.readClient(c.env).clientId,
    redirect_uri: setup.callbackUrls[provider],
    response_type: "code",
    scope: config.scope,
    state,
    code_challenge: await createPkceChallenge(codeVerifier),
    code_challenge_method: "S256",
  }).toString();
  return c.redirect(url.toString(), 302);
});

authRoutes.get("/:signInProvider/callback", async (c) => {
  const refuse = (error: SignInError) => c.redirect(`/sign-in?error=${error}`, 302);
  const provider = c.req.param("signInProvider");
  // The sign-in page names the provider's two variables, so it needs to know which provider turned the app down.
  const rejectApp = () => c.redirect(`/sign-in?error=${"app_rejected" satisfies SignInError}&provider=${provider}`, 302);
  const origin = new URL(c.req.url).origin;
  const setup = await readSetupState(c.env, origin);
  if (!isSignInProvider(provider) || !setup.isSignInConfigured) return c.redirect("/", 302);

  const saved = await takeSignIn(c, provider, c.req.query("state"));
  if (!saved) return refuse("expired");
  const providerErrorCode = c.req.query("error");
  if (providerErrorCode) {
    console.error("sign-in refused by the provider", provider, providerErrorCode);
    if (isAppRejectionCode(providerErrorCode)) return rejectApp();
    // Only the person cancelling is "denied"; anything else on the provider's side is worth another try.
    return refuse(providerErrorCode === "access_denied" ? "denied" : "failed");
  }
  const code = c.req.query("code");
  if (!code) return refuse("denied");

  const config = SIGN_IN_PROVIDER_CONFIGS[provider];
  let emails;
  try {
    emails = await config.fetchEmails({ code, codeVerifier: saved.codeVerifier, redirectUri: setup.callbackUrls[provider], ...config.readClient(c.env) });
  } catch (error) {
    if (!(error instanceof SignInProviderError)) throw error;
    console.error("sign-in failed", error.message);
    return error instanceof SignInProviderCodeError && isAppRejectionCode(error.code) ? rejectApp() : refuse("failed");
  }

  const allowed = emails.filter((e) => isEmailAllowed(c.env, e.email));
  const verified = allowed.find((e) => e.isVerified);
  if (!verified) {
    // Only emails on the Allowlist get an entry, so strangers can't fill the table or anyone's history.
    for (const email of new Set(allowed.map((e) => e.email.trim().toLowerCase()))) {
      const input = { action: "sign_in_refused", detail: { signInProvider: provider }, outcome: "failed", failure: "not_verified" } as const;
      await recordActivity(c.env.DB, buildActor(c.req.raw, email), input);
    }
    return refuse(allowed.length > 0 ? "not_verified" : "not_allowed");
  }

  const email = verified.email.trim().toLowerCase();
  await startSession(c, email);
  await recordActivity(c.env.DB, buildActor(c.req.raw, email), { action: "sign_in", detail: { signInProvider: provider } });
  await recordInstanceUrl(c.env.DB, origin);
  return c.redirect(saved.returnTo, 302);
});
