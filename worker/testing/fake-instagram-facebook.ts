// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * A fake Instagram reached through Facebook Login: Facebook's login, two Pages with a linked Instagram
 * account and one without, on top of the fake container API at graph.facebook.com.
 */
import { GRAPH_VERSION } from "../connectors/meta/graph";
import { createFakeContainerApi, type FakeContainerApi } from "./fake-meta";

/** The Graph API the fake answers. */
export const INSTAGRAM_FACEBOOK_API = `https://graph.facebook.com/${GRAPH_VERSION}`;
/** The request that publishes a post. */
export const INSTAGRAM_FACEBOOK_PUBLISH = `POST ${INSTAGRAM_FACEBOOK_API}/*/media_publish`;
/** The Instagram account linked to the Bakery Page. */
export const BAKERY_INSTAGRAM_ID = "17841400000000011";
/** The Instagram account linked to the Café Page. */
export const CAFE_INSTAGRAM_ID = "17841400000000012";

/**
 * The fake. `pages` is what /me/accounts lists (Instagram accounts linked to Pages); `assignedAccounts` is
 * what /me/assigned_instagram_accounts lists (Unified login hands Instagram accounts over directly), empty
 * by default; `assignedStatus` lets a test make that call fail.
 */
export interface FakeInstagramFacebook extends FakeContainerApi {
  pages: Record<string, unknown>[];
  assignedAccounts: Record<string, unknown>[];
  assignedStatus: number;
}

const PAGES = [
  {
    id: "104000000000001",
    name: "Rye & Co Bakery",
    access_token: "fb-page-bakery",
    instagram_business_account: { id: BAKERY_INSTAGRAM_ID, username: "ryeandco", name: "Rye & Co", profile_picture_url: "https://scontent.cdninstagram.com/b.jpg" },
  },
  { id: "104000000000002", name: "Rye & Co Café", access_token: "fb-page-cafe", instagram_business_account: { id: CAFE_INSTAGRAM_ID, username: "ryeandco.cafe" } },
  // A Page with no Instagram account: skipped.
  { id: "104000000000003", name: "Rye & Co Recipes", access_token: "fb-page-recipes" },
];

/** Creates the fake with its three Pages. */
export function createFakeInstagramFacebook(): FakeInstagramFacebook {
  const container = createFakeContainerApi({
    api: INSTAGRAM_FACEBOOK_API,
    createPath: "media",
    publishPath: "media_publish",
    limitPath: "content_publishing_limit",
    statusField: "status_code",
    permalinkBase: "https://www.instagram.com/p",
    quotaTotal: 100,
  });
  const fake: FakeInstagramFacebook = Object.assign(container, { pages: structuredClone(PAGES), assignedAccounts: [], assignedStatus: 200 });
  const resetContainers = container.reset;
  fake.reset = () => {
    resetContainers();
    fake.pages = structuredClone(PAGES);
    fake.assignedAccounts = [];
    fake.assignedStatus = 200;
  };
  fake.routes = {
    [`GET ${INSTAGRAM_FACEBOOK_API}/oauth/access_token`]: (request) => {
      const params = new URL(request.url).searchParams;
      if (!params.get("client_secret")) return Response.json({ error: { message: "Missing client_secret", code: 101 } }, { status: 400 });
      return Response.json({ access_token: params.get("grant_type") === "fb_exchange_token" ? "fb-user-long" : "fb-user-short", token_type: "bearer" });
    },
    [`GET ${INSTAGRAM_FACEBOOK_API}/me/accounts`]: () => Response.json({ data: fake.pages }),
    [`GET ${INSTAGRAM_FACEBOOK_API}/me/assigned_instagram_accounts`]: () =>
      fake.assignedStatus === 200
        ? Response.json({ data: fake.assignedAccounts })
        : Response.json({ error: { message: "(#100) Tried accessing nonexisting field (assigned_instagram_accounts)", type: "OAuthException", code: 100 } }, { status: fake.assignedStatus }),
    ...container.routes,
  };
  return fake;
}
