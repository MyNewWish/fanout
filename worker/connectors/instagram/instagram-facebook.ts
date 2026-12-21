// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * Instagram (Facebook Business): Instagram professional accounts reached through Facebook Login, the
 * only Instagram login newer Meta apps offer ("API setup with Unified login"). One connect adds the
 * Instagram account linked to every Page the login lists, each its own Account with the Page's login,
 * which doesn't expire. Posting is the shared Instagram code against graph.facebook.com.
 */
import type { JsonObject } from "../../../shared/domain";
import { defineConnector, ConnectorError } from "../../connector";
import { callGraph, GRAPH_VERSION, readGraphId, toGraphError } from "../meta/graph";
import { createInstagramPosting } from "./instagram-posting";

const API = `https://graph.facebook.com/${GRAPH_VERSION}`;
// instagram_* to post; pages_* and business_management so Meta lists the Pages, Business-portfolio ones too, with their Instagram accounts.
const SCOPES = ["instagram_basic", "instagram_content_publish", "pages_show_list", "pages_read_engagement", "business_management"];
const PAGE_FIELDS = "id,name,access_token,instagram_business_account{id,username,name,profile_picture_url}";
const NO_ACCOUNTS_MESSAGE =
  "Facebook found no Page with a linked Instagram professional account. Make sure your Instagram account is a Business or Creator account linked to a Facebook Page, and that you chose that Page (and its Business portfolio) in the login dialog.";

const text = (value: unknown): string | null => (typeof value === "string" && value ? value : null);

/** The Instagram (Facebook Business) Connector. */
export const instagramFacebookConnector = defineConnector({
  id: "instagram_facebook",
  name: "Instagram (Facebook Business)",
  icon: "instagram",
  guide: {
    summary: "For newer Meta apps (API setup with Unified login): posts to an Instagram professional account linked to a Facebook Page, through your own Meta app; free.",
    portalUrl: "https://developers.facebook.com/apps",
    docsUrl: "https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login",
    estimatedMinutes: 20,
    steps: [
      {
        title: "Make the account professional and link a Page",
        body: "In the Instagram app, switch to a **Business** or **Creator** account under **Settings › Account type and tools**, then link it to a Facebook Page. Fanout finds the Instagram account through its Page. If the Page belongs to a Business portfolio, keep the Instagram account in the same portfolio.",
      },
      {
        title: "Create a Meta app for Instagram",
        body: "In **Meta for Developers › My Apps › Create app**, choose the use case **Manage messaging & content on Instagram** and connect it to your Business portfolio. Name it **Fanout**.",
        link: { label: "Open Meta for Developers", url: "https://developers.facebook.com/apps/creation/" },
      },
      {
        title: "Create a login configuration",
        body: "Under **Use cases › Manage messaging & content on Instagram › Customize**, open **API setup with Unified login** and create a login configuration with **instagram_basic** and **instagram_content_publish**, plus **pages_show_list**, **pages_read_engagement** and **business_management** if it offers them. Copy its **configuration ID** into the form below.",
      },
      {
        title: "Add the redirect URL",
        body: "Under **Facebook Login for Business › Settings**, paste this into **Valid OAuth Redirect URIs** and save.",
        copy: "callbackUrl",
      },
      {
        title: "Copy the app keys",
        body: "Under **App settings › Basic**, copy the **App ID** and **App secret** into the form below. This is the Meta app ID, not an Instagram app ID.",
      },
      {
        title: "Choose the Pages when you connect",
        body: "Facebook's login dialog asks which Business portfolios, Pages and Instagram accounts Fanout may use. Choose the Pages whose Instagram accounts you want to post to. Each Instagram account becomes its own Account.",
      },
    ],
    testModeNotes: [
      "While the app is in Development mode, it needs no App Review: it works for people with a role on the app, so add yourself (and anyone else who connects) under **App roles**.",
      "A Live app needs Meta's App Review for these permissions before people without a role on the app can connect.",
      "If an Instagram account is missing, check it is a Business or Creator account linked to a Page, then connect again and choose that Page.",
      "If your Meta app still offers API setup with Instagram login (older apps), the Instagram Connector works too, with no Facebook Page needed.",
    ],
  },
  appFields: [
    { key: "appId", label: "App ID", help: "The Meta app ID, under App settings › Basic; not the Instagram app ID.", pattern: "^[0-9]{6,}$" },
    { key: "appSecret", label: "App secret", isSecret: true },
    {
      key: "configId",
      label: "Login configuration ID",
      isOptional: true,
      help: "From API setup with Unified login. Empty: Fanout asks for the permissions itself.",
      pattern: "^[0-9]{6,}$",
    },
  ],
  connect: {
    kind: "oauth",
    scopes: SCOPES,
    pkce: "none",
    buildAuthorizeUrl({ app, redirectUri, state }) {
      const url = new URL(`https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth`);
      // A login configuration sets the permissions itself, and Facebook Login for Business refuses a competing scope.
      const permissions: Record<string, string> = app.configId ? { config_id: app.configId } : { scope: SCOPES.join(",") };
      url.search = new URLSearchParams({ client_id: app.appId ?? "", redirect_uri: redirectUri, ...permissions, response_type: "code", state }).toString();
      return url.toString();
    },
    async exchangeCode({ app, redirectUri, code, fetch }) {
      if (!app.appId || !app.appSecret) throw new ConnectorError("Add your Meta App ID and secret first.");
      const query = (params: Record<string, string>) => `${API}/oauth/access_token?${new URLSearchParams({ client_id: app.appId!, client_secret: app.appSecret!, ...params })}`;
      const short = await fetch(query({ redirect_uri: redirectUri, code }));
      const shortData = (await short.json().catch(() => ({}))) as JsonObject;
      if (!short.ok || typeof shortData.access_token !== "string") throw toGraphError(short.status, shortData, short, "Facebook sign-in failed");
      const long = await fetch(query({ grant_type: "fb_exchange_token", fb_exchange_token: shortData.access_token }));
      const longData = (await long.json().catch(() => ({}))) as JsonObject;
      // Page logins made from a long-lived user login don't expire.
      const userToken = long.ok && typeof longData.access_token === "string" ? longData.access_token : shortData.access_token;
      const pages = await callGraph(fetch, `${API}/me/accounts?fields=${PAGE_FIELDS}&limit=100`, userToken, "Facebook Page list");
      const list = (Array.isArray(pages.data) ? pages.data : []) as JsonObject[];
      const connected = list.flatMap((page) => {
        const instagram = (page.instagram_business_account ?? null) as JsonObject | null;
        const instagramId = instagram ? readGraphId(instagram) : null;
        const pageId = readGraphId(page);
        if (!instagram || !instagramId || !pageId || typeof page.access_token !== "string") return [];
        const username = text(instagram.username);
        return [
          {
            platformUserId: instagramId,
            username,
            displayName: text(instagram.name) ?? username,
            avatarUrl: text(instagram.profile_picture_url),
            tokens: { accessToken: page.access_token, refreshToken: null, expiresAt: null, refreshExpiresAt: null, secret: null },
            meta: { pageId },
          },
        ];
      });
      if (connected.length === 0) throw new ConnectorError(NO_ACCOUNTS_MESSAGE);
      return connected;
    },
  },
  ...createInstagramPosting(API),
});
