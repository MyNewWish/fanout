// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

// LinkedIn Company Pages through the Worker (seam 1): every administered Page from one connect, each posted to as the company.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AccountSummary, PostDetail } from "../../shared/api";
import { createFakeLinkedIn } from "../testing/fake-linkedin";
import { createPostingHarness, type PostingHarness } from "../testing/posting-harness";

let world: PostingHarness;
const fakeLinkedIn = createFakeLinkedIn();

beforeEach(async () => {
  world = await createPostingHarness();
  fakeLinkedIn.reset();
  for (const [route, handler] of Object.entries(fakeLinkedIn.routes)) world.network.on(route, handler);
  await world.call("PUT", "/api/connectors/linkedin_pages/app", { values: { clientId: "77pagesapp", clientSecret: "li-pages-secret" } });
});
afterEach(() => vi.unstubAllGlobals());

async function connect(): Promise<{ headers: Headers }> {
  const { body } = await world.call<{ redirectUrl: string }>("POST", "/api/connectors/linkedin_pages/connect", {});
  return world.call("GET", `/oauth/linkedin_pages/callback?code=c&state=${new URL(body.redirectUrl).searchParams.get("state")}`);
}

it("asks for the Community Management permissions to list Pages and post as them when no Page IDs are typed", async () => {
  const { body } = await world.call<{ redirectUrl: string }>("POST", "/api/connectors/linkedin_pages/connect", {});

  const scopes = new URL(body.redirectUrl).searchParams.get("scope")?.split(" ");

  expect(scopes).toEqual(["w_organization_social", "rw_organization_admin"]);
});

describe("with Page IDs typed in", () => {
  /** LinkedIn without the admin scope: it won't list the member's Pages or look them up. */
  function refuseAdminCalls(): void {
    const refused = () => Response.json({ status: 403, serviceErrorCode: 100, message: "Not enough permissions to access: organizationAcls" }, { status: 403 });
    world.network.on("GET https://api.linkedin.com/rest/organizationAcls", refused);
    world.network.on("GET https://api.linkedin.com/rest/organizationsLookup", refused);
  }

  beforeEach(async () => {
    await world.call("PUT", "/api/connectors/linkedin_pages/app", { values: { clientId: "77pagesapp", clientSecret: "li-pages-secret", pageIds: "2414183, 5583111" } });
  });

  it("asks only for the permission to post", async () => {
    const { body } = await world.call<{ redirectUrl: string }>("POST", "/api/connectors/linkedin_pages/connect", {});

    const scopes = new URL(body.redirectUrl).searchParams.get("scope")?.split(" ");

    expect(scopes).toEqual(["w_organization_social"]);
  });

  it("connects the typed Pages without listing the member's roles and posts to each as the company", async () => {
    await connect();
    const pages = (await world.call<AccountSummary[]>("GET", "/api/accounts")).body;

    const { body: created } = await world.call<PostDetail>("POST", "/api/posts", { text: "Saturday market", accountIds: pages.map((p) => p.id), schedule: { kind: "now" } });
    await world.env.DELIVERY.runAlarms();
    const detail = await world.readPost(created.post.id);

    expect(pages.map((p) => p.label).sort()).toEqual(["Rye & Co Bakery", "Rye & Co Café"]);
    expect(world.network.requests.some((r) => r.url.pathname === "/rest/organizationAcls")).toBe(false);
    expect(detail.deliveries.map((d) => d.status)).toEqual(["published", "published"]);
    expect(fakeLinkedIn.posts.map((p) => p.body.author).sort()).toEqual(["urn:li:organization:2414183", "urn:li:organization:5583111"]);
  });

  it("names a Page after its ID when LinkedIn won't look it up", async () => {
    refuseAdminCalls();

    await connect();
    const pages = (await world.call<AccountSummary[]>("GET", "/api/accounts")).body;

    expect(pages.map((p) => [p.label, p.avatarUrl]).sort()).toEqual([
      ["LinkedIn Page 2414183", null],
      ["LinkedIn Page 5583111", null],
    ]);
  });

  it("refuses Page IDs that aren't numbers", async () => {
    const { status } = await world.call("PUT", "/api/connectors/linkedin_pages/app", { values: { clientId: "77pagesapp", clientSecret: "li-pages-secret", pageIds: "rye-and-co" } });

    expect(status).toBe(400);
  });
});

it("connects every Page the member administers and posts to each as the company", async () => {
  const callback = await connect();
  const pages = (await world.call<AccountSummary[]>("GET", "/api/accounts")).body;

  const { body: created } = await world.call<PostDetail>("POST", "/api/posts", { text: "Saturday market", accountIds: pages.map((p) => p.id), schedule: { kind: "now" } });
  await world.env.DELIVERY.runAlarms();
  const detail = await world.readPost(created.post.id);

  const connected = new URL(callback.headers.get("location") ?? "", "https://f.example").searchParams.get("connected");

  expect(connected?.split(", ").sort()).toEqual(["Rye & Co Bakery", "Rye & Co Café"]);
  expect(pages.map((p) => [p.connectorId, p.label, p.avatarUrl]).sort()).toEqual([
    ["linkedin_pages", "Rye & Co Bakery", "https://media.licdn.com/dms/image/C4D0BAQE6V6rj/logo"],
    ["linkedin_pages", "Rye & Co Café", null],
  ]);
  expect(detail.deliveries.map((d) => d.status)).toEqual(["published", "published"]);
  expect(fakeLinkedIn.posts.map((p) => p.body.author).sort()).toEqual(["urn:li:organization:2414183", "urn:li:organization:5583111"]);
});

it("explains what is missing when the member administers no Page", async () => {
  fakeLinkedIn.pages = fakeLinkedIn.pages.filter((page) => page.role === "ANALYST");

  const callback = await connect();
  const error = new URL(callback.headers.get("location") ?? "", "https://f.example").searchParams.get("error");

  expect(error).toContain("administrator");
  expect(error).toContain("Community Management API");
  expect((await world.call<AccountSummary[]>("GET", "/api/accounts")).body).toEqual([]);
});
