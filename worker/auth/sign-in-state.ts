// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * A sign-in in progress, kept in the browser that started it: one encrypted, short-lived cookie. So
 * starting a sign-in stores nothing for strangers, and no other browser can finish it.
 */
import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { SignInProvider } from "../../shared/api";
import type { Millis } from "../../shared/domain";
import { decryptJson, encryptJson } from "../crypto";
import type { AppEnv } from "../http/app-env";
import { COOKIE_OPTIONS } from "../http/cookie-options";

/** The cookie's name; Hono adds the __Host- prefix, as for the session cookie. */
const SIGN_IN_COOKIE = "fanout_sign_in";
/** How long the browser has to come back from GitHub or Google. */
const SIGN_IN_STATE_LIFETIME_MS = 10 * 60_000;
/** The encryption purpose, so nothing else encrypted with ENCRYPTION_KEY passes for a sign-in. */
const SIGN_IN_PURPOSE = "sign-in-state";

/** What a sign-in remembers between start and callback. */
export interface SignInState {
  /** The random token GitHub or Google sends back in the callback URL. */
  state: string;
  provider: SignInProvider;
  codeVerifier: string;
  returnTo: string;
  expiresAt: Millis;
}

/** Largest encrypted value (base64url, so a byte a character): browsers drop a cookie whose name and value pass 4,096 bytes. https://datatracker.ietf.org/doc/html/draft-ietf-httpbis-rfc6265bis#section-5.6 */
const MAX_COOKIE_VALUE_BYTES = 4000;

/** Remembers a sign-in in this browser, replacing any earlier one. A return path too long for a cookie becomes "/". */
export async function rememberSignIn(c: Context<AppEnv>, signIn: Omit<SignInState, "expiresAt">): Promise<void> {
  const remembered: SignInState = { ...signIn, expiresAt: Date.now() + SIGN_IN_STATE_LIFETIME_MS };
  const encrypt = (value: SignInState) => encryptJson(c.env.ENCRYPTION_KEY, value, SIGN_IN_PURPOSE);
  let value = await encrypt(remembered);
  if (value.length > MAX_COOKIE_VALUE_BYTES) value = await encrypt({ ...remembered, returnTo: "/" });
  setCookie(c, SIGN_IN_COOKIE, value, { ...COOKIE_OPTIONS, maxAge: SIGN_IN_STATE_LIFETIME_MS / 1000 });
}

/**
 * The sign-in this browser started with this provider and state token, or null when there's none or it
 * expired. The browser forgets it, unless the callback belongs to another sign-in: one from an older
 * tab, or a made-up one, mustn't break the one in progress.
 */
export async function takeSignIn(c: Context<AppEnv>, provider: SignInProvider, state: string | undefined): Promise<SignInState | null> {
  const cookie = getCookie(c, SIGN_IN_COOKIE, "host");
  if (!cookie) return null;
  const signIn = await decryptJson<SignInState>(c.env.ENCRYPTION_KEY, cookie, SIGN_IN_PURPOSE).catch(() => null);
  const isLive = signIn !== null && signIn.expiresAt > Date.now();
  if (isLive && (signIn.state !== state || signIn.provider !== provider)) return null;
  deleteCookie(c, SIGN_IN_COOKIE, COOKIE_OPTIONS);
  return isLive ? signIn : null;
}
