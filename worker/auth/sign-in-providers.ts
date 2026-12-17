// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/** How the Worker talks to GitHub and Google to learn who is signing in. */
import type { SignInProvider } from "../../shared/api";
import type { Env } from "../env";

/** An email the sign-in provider returned, and whether it verified it. */
export interface ProviderEmail {
  email: string;
  isVerified: boolean;
}

/** What one sign-in provider needs. */
interface SignInProviderConfig {
  authorizeUrl: string;
  scope: string;
  readClient(env: Env): { clientId: string; clientSecret: string };
  /** Exchanges the code and returns the account's emails. */
  fetchEmails(input: { code: string; codeVerifier: string; redirectUri: string; clientId: string; clientSecret: string }): Promise<ProviderEmail[]>;
}

/** Thrown when the provider answers with something unusable. */
export class SignInProviderError extends Error {}

async function readJson<T>(response: Response, what: string): Promise<T> {
  if (!response.ok) throw new SignInProviderError(`${what} answered ${response.status}`);
  return (await response.json()) as T;
}

const GITHUB: SignInProviderConfig = {
  authorizeUrl: "https://github.com/login/oauth/authorize",
  scope: "read:user user:email",
  readClient: (env) => ({ clientId: env.AUTH_GITHUB_ID ?? "", clientSecret: env.AUTH_GITHUB_SECRET ?? "" }),
  async fetchEmails({ code, codeVerifier, redirectUri, clientId, clientSecret }) {
    const token = await readJson<{ access_token?: string }>(
      await fetch("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: { accept: "application/json", "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, code, redirect_uri: redirectUri, code_verifier: codeVerifier }),
      }),
      "GitHub's token endpoint",
    );
    if (!token.access_token) throw new SignInProviderError("GitHub returned no access token");
    const emails = await readJson<{ email: string; verified: boolean }[]>(
      await fetch("https://api.github.com/user/emails", {
        headers: { authorization: `Bearer ${token.access_token}`, accept: "application/vnd.github+json", "user-agent": "fanout" },
      }),
      "GitHub's emails endpoint",
    );
    return emails.map((e) => ({ email: e.email, isVerified: e.verified === true }));
  },
};

const GOOGLE: SignInProviderConfig = {
  authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
  scope: "openid email",
  readClient: (env) => ({ clientId: env.AUTH_GOOGLE_ID ?? "", clientSecret: env.AUTH_GOOGLE_SECRET ?? "" }),
  async fetchEmails({ code, codeVerifier, redirectUri, clientId, clientSecret }) {
    const token = await readJson<{ access_token?: string }>(
      await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          client_id: clientId,
          client_secret: clientSecret,
          code,
          redirect_uri: redirectUri,
          code_verifier: codeVerifier,
        }),
      }),
      "Google's token endpoint",
    );
    if (!token.access_token) throw new SignInProviderError("Google returned no access token");
    const user = await readJson<{ email?: string; email_verified?: boolean }>(
      await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { authorization: `Bearer ${token.access_token}` } }),
      "Google's userinfo endpoint",
    );
    return user.email ? [{ email: user.email, isVerified: user.email_verified === true }] : [];
  },
};

/** The config for each sign-in provider. */
export const SIGN_IN_PROVIDER_CONFIGS: Record<SignInProvider, SignInProviderConfig> = { github: GITHUB, google: GOOGLE };
