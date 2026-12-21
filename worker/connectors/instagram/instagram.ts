// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * Instagram (professional accounts, Instagram login): only for Meta apps that still offer "API setup with
 * Instagram login", which only older apps have. Newer apps offer only "API setup with Unified login" and
 * connect through the Instagram (Facebook Business) Connector. Posting is the shared Instagram code
 * against graph.instagram.com.
 */
import type { JsonObject, Tokens } from "../../../shared/domain";
import { defineConnector, ConnectorError, type Fetch } from "../../connector";
import { callGraph, GRAPH_VERSION, META_REFRESH_AHEAD_MS, readGraphId, sendGraph, toGraphError } from "../meta/graph";
import { createInstagramPosting } from "./instagram-posting";

const HOST = "https://graph.instagram.com";
const API = `${HOST}/${GRAPH_VERSION}`;
const SCOPES = ["instagram_business_basic", "instagram_business_content_publish"];
const DEFAULT_TOKEN_LIFETIME_S = 60 * 86_400;

function toTokens(data: JsonObject): Tokens {
  const expiresAt = Date.now() + (Number(data.expires_in) || DEFAULT_TOKEN_LIFETIME_S) * 1000;
  // No refresh token: the login renews itself while valid, so the deadline is its own expiry.
  return { accessToken: String(data.access_token), refreshToken: null, expiresAt, refreshExpiresAt: expiresAt, secret: null };
}

async function exchangeForLongLived(fetch: Fetch, appSecret: string, shortToken: string): Promise<Tokens> {
  const answer = await sendGraph(fetch, `${HOST}/access_token?grant_type=ig_exchange_token&client_secret=${encodeURIComponent(appSecret)}`, shortToken);
  // Without the exchange the login lasts an hour; carry on with it rather than fail the connect.
  return answer.response.ok && typeof answer.data.access_token === "string" ? toTokens(answer.data) : toTokens({ access_token: shortToken, expires_in: 3600 });
}

export const instagramConnector = defineConnector({
  id: "instagram",
  name: "Instagram",
  icon: "instagram",
  guide: {
    summary: "For older Meta apps that still offer API setup with Instagram login: posts to a professional (Business or Creator) account; free. Newer apps use Instagram (Facebook Business).",
    portalUrl: "https://developers.facebook.com/apps",
    docsUrl: "https://developers.facebook.com/docs/instagram-platform",
    estimatedMinutes: 15,
    steps: [
      {
        title: "Make the account professional",
        body: "In the Instagram app, open **Settings › Account type and tools** and switch to a **Business** or **Creator** account. Personal accounts can't post through the API.",
      },
      {
        title: "Create a Meta app for Instagram",
        body: "In **Meta for Developers › My Apps › Create app**, choose the use case **Manage messaging & content on Instagram**. Name it **Fanout**.",
        link: { label: "Open Meta for Developers", url: "https://developers.facebook.com/apps/creation/" },
      },
      {
        title: "Set up Instagram business login",
        body: "Under **Use cases › Instagram API › API setup with Instagram login**, open **Set up Instagram business login** and paste this as the **Redirect URL**.",
        copy: "callbackUrl",
      },
      {
        title: "Add your account as a tester",
        body: "Under **App roles › Roles**, add your Instagram account as an **Instagram Tester**, then accept the invite in Instagram under **Settings › Website permissions › Tester invites**.",
      },
      {
        title: "Copy the app keys",
        body: "On the same API setup page, copy the **Instagram app ID** and **Instagram app secret** (not the Meta app's) into the form below.",
      },
    ],
    testModeNotes: [
      "Only older Meta apps offer API setup with Instagram login. If your app offers only API setup with Unified login, use the Instagram (Facebook Business) Connector instead: this one can't sign in with it.",
      "An app in Development mode only posts for its testers. That's fine for your own accounts.",
    ],
  },
  appFields: [
    { key: "appId", label: "Instagram app ID", help: "Under API setup with Instagram login; not the Meta app ID.", pattern: "^[0-9]{6,}$" },
    { key: "appSecret", label: "Instagram app secret", isSecret: true },
  ],
  connect: {
    kind: "oauth",
    scopes: SCOPES,
    pkce: "none",
    buildAuthorizeUrl({ app, redirectUri, state }) {
      const url = new URL("https://www.instagram.com/oauth/authorize");
      url.search = new URLSearchParams({ client_id: app.appId ?? "", redirect_uri: redirectUri, scope: SCOPES.join(","), response_type: "code", state }).toString();
      return url.toString();
    },
    async exchangeCode({ app, redirectUri, code, fetch }) {
      if (!app.appId || !app.appSecret) throw new ConnectorError("Add your Instagram app ID and secret first.");
      const response = await fetch("https://api.instagram.com/oauth/access_token", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ client_id: app.appId, client_secret: app.appSecret, grant_type: "authorization_code", redirect_uri: redirectUri, code }),
      });
      const data = (await response.json().catch(() => ({}))) as JsonObject;
      // Instagram answers flat, or as { data: [{ access_token, user_id }] }.
      const row = (Array.isArray(data.data) ? data.data[0] : data) as JsonObject | undefined;
      if (!response.ok || typeof row?.access_token !== "string") throw toGraphError(response.status, data, response, "Instagram sign-in failed");
      const tokens = await exchangeForLongLived(fetch, app.appSecret, row.access_token);
      const me = await callGraph(fetch, `${API}/me?fields=user_id,username,name,profile_picture_url`, tokens.accessToken, "Instagram profile lookup");
      const id = typeof me.user_id === "string" || typeof me.user_id === "number" ? String(me.user_id) : readGraphId(me);
      if (!id) throw new ConnectorError("Instagram didn't say which account signed in. Try again.", { isRetryable: true });
      const username = typeof me.username === "string" ? me.username : null;
      return [
        {
          platformUserId: id,
          username,
          displayName: typeof me.name === "string" && me.name ? me.name : username,
          avatarUrl: typeof me.profile_picture_url === "string" ? me.profile_picture_url : null,
          tokens,
          meta: {},
        },
      ];
    },
  },
  // Long-lived logins renew themselves while valid and at least a day old (Instagram business login docs).
  tokenRefresh: {
    refreshAheadMs: META_REFRESH_AHEAD_MS,
    isRenewedInBackground: true,
    canRefresh: () => true,
    async refreshTokens(ctx) {
      const data = await callGraph(ctx.fetch, `${HOST}/refresh_access_token?grant_type=ig_refresh_token`, ctx.account.tokens.accessToken, "Instagram login renewal");
      if (typeof data.access_token !== "string") throw new ConnectorError("Instagram didn't renew the login. Reconnect the account.", { needsReconnect: true });
      return toTokens(data);
    },
  },
  ...createInstagramPosting(API),
});
