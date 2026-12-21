// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

import { beforeEach, describe, expect, it } from "vitest";
import type { AccountId, AccountRecord } from "../../../shared/domain";
import { describeConnectorContract } from "../../testing/connector-contract";
import { BAKERY_INSTAGRAM_ID, CAFE_INSTAGRAM_ID, createFakeInstagramFacebook, INSTAGRAM_FACEBOOK_API, INSTAGRAM_FACEBOOK_PUBLISH } from "../../testing/fake-instagram-facebook";
import { createFakeNetwork } from "../../testing/fake-network";
import { createTestMedia } from "../../testing/test-media";
import { instagramFacebookConnector } from "./instagram-facebook";

const fake = createFakeInstagramFacebook();
beforeEach(() => fake.reset());

const app = { appId: "2372435293559272", appSecret: "meta-secret" };
const account: AccountRecord = {
  id: "acc_igfb" as AccountId,
  connectorId: "instagram_facebook",
  platformUserId: BAKERY_INSTAGRAM_ID,
  label: "Brand",
  username: "ryeandco",
  displayName: "Rye & Co",
  avatarUrl: null,
  status: "active",
  reconnectAt: null,
  createdAt: 0,
  tokens: { accessToken: "fb-page-bakery", refreshToken: null, expiresAt: null, refreshExpiresAt: null, secret: null },
  meta: { pageId: "104000000000001" },
};
const photo = (id: string) => createTestMedia({ type: "image/jpeg" }, id);

describeConnectorContract({
  connector: instagramFacebookConnector,
  app,
  account,
  connect: { callback: { code: "auth-code", state: "s" }, routes: fake.routes },
  // Instagram needs media: its "text post" is a photo with a caption.
  textPost: { text: "Fresh rye loaves this Saturday #bread", media: [photo("t1")], options: {}, routes: fake.routes },
  imagePost: { text: "Three loaves", media: [photo("m1"), photo("m2")], options: {}, routes: fake.routes },
  videoPost: {
    text: "Shaping rye",
    media: [createTestMedia({ type: "video/mp4", sizeBytes: 9 * 1024 * 1024 })],
    options: { coverAtSeconds: 2.5 },
    interruptedRoute: `GET ${INSTAGRAM_FACEBOOK_API}/*`,
    routes: fake.routes,
  },
  createPostRoute: INSTAGRAM_FACEBOOK_PUBLISH,
  unauthorizedResponse: () => Response.json({ error: { message: "Error validating access token: Session has expired", type: "OAuthException", code: 190 } }, { status: 400 }),
  rejectedResponse: () => Response.json({ error: { message: "The aspect ratio is not supported.", type: "OAuthException", code: 36003, error_user_title: "Invalid aspect ratio" } }, { status: 400 }),
});

describe("Instagram (Facebook Business) specifics", () => {
  const connect = () => {
    const network = createFakeNetwork(fake.routes);
    if (instagramFacebookConnector.connect.kind !== "oauth") throw new Error("expected an OAuth Connector");
    return instagramFacebookConnector.connect.exchangeCode({
      app,
      redirectUri: "https://fanout.example.workers.dev/oauth/instagram_facebook/callback",
      code: "c",
      codeVerifier: null,
      params: new URLSearchParams({ code: "c" }),
      fetch: network.fetch,
    });
  };

  it("adds the Instagram account linked to each Page, posting with that Page's login, and skips Pages without one", async () => {
    const accounts = await connect();

    expect(accounts.map((a) => [a.platformUserId, a.username, a.displayName, a.tokens.accessToken, a.tokens.expiresAt, a.meta])).toEqual([
      [BAKERY_INSTAGRAM_ID, "ryeandco", "Rye & Co", "fb-page-bakery", null, { pageId: "104000000000001" }],
      [CAFE_INSTAGRAM_ID, "ryeandco.cafe", "ryeandco.cafe", "fb-page-cafe", null, { pageId: "104000000000002" }],
    ]);
    expect(accounts[0]?.avatarUrl).toBe("https://scontent.cdninstagram.com/b.jpg");
  });

  it("says what to check when the login gives no Instagram account, directly or through a Page", async () => {
    fake.pages = fake.pages.map(({ instagram_business_account: _, ...page }) => page);

    await expect(connect()).rejects.toThrow(/no Instagram account.*business_management/);
  });

  it("falls back to the Pages when the login can't list Instagram accounts directly", async () => {
    fake.assignedStatus = 400;

    expect((await connect()).map((a) => a.platformUserId)).toEqual([BAKERY_INSTAGRAM_ID, CAFE_INSTAGRAM_ID]);
  });
});
