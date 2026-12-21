// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * Instagram (Facebook Business): Instagram professional accounts reached through Facebook Login, the
 * only Instagram login newer Meta apps offer ("API setup with Unified login"). One connect adds every
 * Instagram account the login was given, each its own Account: Unified login hands them over directly
 * (posting with the user login); classic Facebook Login reaches them through their Pages (posting with
 * each Page's login, which doesn't expire). Posting is the shared Instagram code against graph.facebook.com.
 */
import type { JsonObject } from "../../../shared/domain";
import { defineConnector, ConnectorError, type Fetch } from "../../connector";
import { callGraph, exchangeFacebookCode, GRAPH_VERSION, listFacebookPages, readGraphId, type FacebookLogin } from "../meta/graph";
import { createInstagramPosting } from "./instagram-posting";

const API = `https://graph.facebook.com/${GRAPH_VERSION}`;
// instagram_* to post; pages_* and business_management so Meta lists the Pages, Business-portfolio ones too, with their Instagram accounts.
const SCOPES = ["instagram_basic", "instagram_content_publish", "pages_show_list", "pages_read_engagement", "business_management"];
const INSTAGRAM_FIELDS = "id,username,name,profile_picture_url";
const PAGE_FIELDS = `id,name,access_token,instagram_business_account{${INSTAGRAM_FIELDS}}`;
const NO_ACCOUNTS_MESSAGE =
  "Facebook gave Fanout no Instagram account. Make sure your Instagram account is a Business or Creator account, that you chose it in the login dialog, and that your login configuration has business_management (or, without a configuration, that the account is linked to a Facebook Page you chose).";

/** The value if it is a non-empty string, else null. */
const readText = (value: unknown): string | null => (typeof value === "string" && value ? value : null);

/** The Instagram accounts a Unified login was given directly; none when the login can't read them (classic Facebook Login). */
async function listAssignedAccounts(fetch: Fetch, userToken: string): Promise<JsonObject[]> {
  try {
    const data = await callGraph(fetch, `${API}/me/assigned_instagram_accounts?fields=${INSTAGRAM_FIELDS}&limit=100`, userToken, "Instagram account list");
    return ((Array.isArray(data.data) ? data.data : []) as JsonObject[]).filter((account) => readGraphId(account));
  } catch {
    return [];
  }
}

/** One Instagram account as a connected Account, posting with `login`. */
function toAccount(instagram: JsonObject, login: FacebookLogin, meta: JsonObject) {
  const username = readText(instagram.username);
  return {
    platformUserId: readGraphId(instagram)!,
    username,
    displayName: readText(instagram.name) ?? username,
    avatarUrl: readText(instagram.profile_picture_url),
    tokens: { accessToken: login.accessToken, refreshToken: null, expiresAt: login.expiresAt, refreshExpiresAt: login.expiresAt, secret: null },
    meta,
  };
}

/** The Instagram (Facebook Business) Connector. */
export const instagramFacebookConnector = defineConnector({
  id: "instagram_facebook",
  name: "Instagram (Facebook Business)",
  icon: "instagram",
  guide: {
    summary: "For newer Meta apps (API setup with Unified login): posts to an Instagram professional account in your Business portfolio through your own Meta app; free.",
    portalUrl: "https://developers.facebook.com/apps",
    docsUrl: "https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login",
    estimatedMinutes: 20,
    steps: [
      {
        title: "Make the account professional",
        body: "In the Instagram app, switch to a **Business** or **Creator** account under **Settings › Account type and tools**, and add it to the Business portfolio your Meta app is connected to. With a login configuration no Facebook Page is needed; without one, link the account to a Facebook Page.",
      },
      {
        title: "Create a Meta app for Instagram",
        body: "In **Meta for Developers › My Apps › Create app**, choose the use case **Manage messaging & content on Instagram** and connect it to your Business portfolio. Name it **Fanout**.",
        link: { label: "Open Meta for Developers", url: "https://developers.facebook.com/apps/creation/" },
      },
      {
        title: "Create a login configuration",
        body: "Under **Use cases › Manage messaging & content on Instagram › Customize**, open **API setup with Unified login** and create a login configuration with only **instagram_basic**, **instagram_content_publish** and **business_management** (Fanout lists the Instagram accounts with it). Leave out ads, comments and messages: Fanout only posts. Copy its **configuration ID** into the form below.",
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
        body: "Facebook's login dialog asks which Business portfolios and Instagram accounts (or Pages) Fanout may use. Choose the Instagram accounts you want to post to. Each becomes its own Account.",
      },
    ],
    testModeNotes: [
      "While the app is in Development mode, it needs no App Review: it works for people with a role on the app, so add yourself (and anyone else who connects) under **App roles**.",
      "A Live app needs Meta's App Review for these permissions before people without a role on the app can connect.",
      "If an Instagram account is missing, check it is a Business or Creator account in your Business portfolio and that the login configuration has business_management, then connect again and choose it.",
      "If your Meta app still offers API setup with Instagram login (older apps), the Instagram Connector works too.",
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
    async exchangeCode(input) {
      const login = await exchangeFacebookCode(input);
      // Unified login hands the Instagram accounts over directly, and they post with the user login.
      const assigned = await listAssignedAccounts(input.fetch, login.accessToken);
      if (assigned.length > 0) return assigned.map((instagram) => toAccount(instagram, { accessToken: login.accessToken, expiresAt: login.expiresAt }, {}));
      // Classic Facebook Login reaches them through the Pages they're linked to, posting with each Page's login.
      const pages = await listFacebookPages(input.fetch, login.accessToken, PAGE_FIELDS);
      const connected = pages.flatMap((page) => {
        const instagram = (page.instagram_business_account ?? null) as JsonObject | null;
        const pageId = readGraphId(page);
        if (!instagram || !readGraphId(instagram) || !pageId || typeof page.access_token !== "string") return [];
        return [toAccount(instagram, { accessToken: page.access_token, expiresAt: null }, { pageId })];
      });
      if (connected.length === 0) throw new ConnectorError(NO_ACCOUNTS_MESSAGE);
      return connected;
    },
  },
  ...createInstagramPosting(API),
});
