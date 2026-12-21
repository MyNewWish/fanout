// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

// Instagram (Facebook Business) through the Worker (seam 1): the Facebook login it asks for, every linked Instagram account from one connect, and a post through graph.facebook.com.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AccountSummary, PostDetail } from "../../shared/api";
import type { Media } from "../../shared/domain";
import { BAKERY_INSTAGRAM_ID, CAFE_INSTAGRAM_ID, createFakeInstagramFacebook, INSTAGRAM_FACEBOOK_API } from "../testing/fake-instagram-facebook";
import { createPostingHarness, type PostingHarness } from "../testing/posting-harness";

let world: PostingHarness;
const fake = createFakeInstagramFacebook();

beforeEach(async () => {
  world = await createPostingHarness();
  fake.reset();
  for (const [route, handler] of Object.entries(fake.routes)) world.network.on(route, handler);
  await world.call("PUT", "/api/connectors/instagram_facebook/app", { values: { appId: "2372435293559272", appSecret: "meta-secret" } });
});
afterEach(() => vi.unstubAllGlobals());

async function connect(): Promise<void> {
  const { body } = await world.call<{ redirectUrl: string }>("POST", "/api/connectors/instagram_facebook/connect", {});
  await world.call("GET", `/oauth/instagram_facebook/callback?code=c&state=${new URL(body.redirectUrl).searchParams.get("state")}`);
}

it("signs in through Facebook's login dialog with the Meta app ID and exactly the five permissions", async () => {
  const { body } = await world.call<{ redirectUrl: string }>("POST", "/api/connectors/instagram_facebook/connect", {});

  const url = new URL(body.redirectUrl);

  expect(`${url.origin}${url.pathname}`).toMatch(/^https:\/\/www\.facebook\.com\/v[\d.]+\/dialog\/oauth$/);
  expect(url.searchParams.get("client_id")).toBe("2372435293559272");
  expect(url.searchParams.get("scope")?.split(",")).toEqual(["instagram_basic", "instagram_content_publish", "pages_show_list", "pages_read_engagement", "business_management"]);
  expect(url.searchParams.get("redirect_uri")).toMatch(/\/oauth\/instagram_facebook\/callback$/);
  expect(url.searchParams.has("config_id")).toBe(false);
});

it("signs in with the Unified login configuration instead of a permission list when its ID is filled in", async () => {
  await world.call("PUT", "/api/connectors/instagram_facebook/app", { values: { appId: "2372435293559272", appSecret: "meta-secret", configId: "1718178126701318" } });
  const { body } = await world.call<{ redirectUrl: string }>("POST", "/api/connectors/instagram_facebook/connect", {});

  const url = new URL(body.redirectUrl);

  expect(url.searchParams.get("config_id")).toBe("1718178126701318");
  expect(url.searchParams.has("scope")).toBe(false);
  expect(url.searchParams.get("response_type")).toBe("code");
});

it("connects the Instagram account of every Page that has one, and posts a photo through graph.facebook.com", async () => {
  await connect();
  const accounts = (await world.call<AccountSummary[]>("GET", "/api/accounts")).body;
  const bakery = accounts.find((a) => a.username === "ryeandco")!;
  const sizeBytes = 2048;
  const photo = (await world.call<Media>("POST", "/api/media", new Uint8Array(sizeBytes), { "content-type": "image/jpeg", "content-length": String(sizeBytes), "x-filename": "loaf.jpg" })).body;

  const { body } = await world.call<PostDetail>("POST", "/api/posts", { text: "Fresh rye", mediaIds: [photo.id], accountIds: [bakery.id], schedule: { kind: "now" } });
  await world.env.DELIVERY.runAlarms();
  const detail = await world.readPost(body.post.id);

  expect(accounts.map((a) => [a.connectorId, a.platformUserId, a.displayName, a.reconnectInDays]).sort()).toEqual([
    ["instagram_facebook", BAKERY_INSTAGRAM_ID, "Rye & Co", null],
    ["instagram_facebook", CAFE_INSTAGRAM_ID, "ryeandco.cafe", null],
  ]);
  expect(detail.deliveries[0]).toMatchObject({ status: "published", url: expect.stringMatching(/^https:\/\/www\.instagram\.com\/p\//) });
  expect(world.network.requests.some((r) => r.method === "POST" && r.url.href === `${INSTAGRAM_FACEBOOK_API}/${BAKERY_INSTAGRAM_ID}/media_publish`)).toBe(true);
});

it("connects the Instagram account a Unified login hands over directly, with no Facebook Page, and posts with that login", async () => {
  fake.pages = [];
  fake.assignedAccounts = [{ id: BAKERY_INSTAGRAM_ID, username: "ryeandco", name: "Rye & Co", profile_picture_url: "https://scontent.cdninstagram.com/b.jpg" }];
  await connect();
  const accounts = (await world.call<AccountSummary[]>("GET", "/api/accounts")).body;
  const sizeBytes = 2048;
  const photo = (await world.call<Media>("POST", "/api/media", new Uint8Array(sizeBytes), { "content-type": "image/jpeg", "content-length": String(sizeBytes), "x-filename": "loaf.jpg" })).body;

  const { body } = await world.call<PostDetail>("POST", "/api/posts", { text: "Fresh rye", mediaIds: [photo.id], accountIds: [accounts[0]!.id], schedule: { kind: "now" } });
  await world.env.DELIVERY.runAlarms();
  const publish = world.network.requests.find((r) => r.method === "POST" && r.url.href === `${INSTAGRAM_FACEBOOK_API}/${BAKERY_INSTAGRAM_ID}/media_publish`);

  expect(accounts.map((a) => [a.connectorId, a.platformUserId, a.displayName])).toEqual([["instagram_facebook", BAKERY_INSTAGRAM_ID, "Rye & Co"]]);
  expect((await world.readPost(body.post.id)).deliveries[0]?.status).toBe("published");
  expect(new URLSearchParams(publish?.body).get("access_token")).toBe("fb-user-long");
});
