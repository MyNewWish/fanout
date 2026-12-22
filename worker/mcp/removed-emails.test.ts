// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

// What the cron does after an email leaves the Allowlist, through the Worker (seam 1).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker from "../index";
import { createFakeContext } from "../testing/fake-env";
import type { FakeKV } from "../testing/fake-kv";
import { approveMcpClient, callMcp, consentToMcpClient, registerMcpClient } from "../testing/mcp-client";
import { createPostingHarness, type PostingHarness } from "../testing/posting-harness";
import { ORIGIN } from "../testing/sign-in";

const OWNER = "owner@example.com";
const FRIEND = "friend@example.com";

let world: PostingHarness;

beforeEach(async () => {
  world = await createPostingHarness();
  world.env.ALLOWED_EMAILS = `${OWNER}, ${FRIEND}`;
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function runCron(): Promise<void> {
  await worker.scheduled({ cron: "*/15 * * * *", scheduledTime: Date.now() } as unknown as ScheduledController, world.env);
}

/** Registers a client and has this person approve it. */
async function approveNewClient(email: string) {
  return approveMcpClient(world.env, world.network, await registerMcpClient(world.env), email);
}

async function isSignedIn(cookie: string): Promise<boolean> {
  const response = await worker.fetch(new Request(`${ORIGIN}/api/session`, { headers: { cookie } }), world.env, createFakeContext());
  return ((await response.json()) as { isSignedIn: boolean }).isSignedIn;
}

function countGrants(): number {
  return [...(world.env.OAUTH_KV as unknown as FakeKV).entries.keys()].filter((key) => key.startsWith("grant:")).length;
}

function readEmails(table: "sessions" | "mcp_client_usage" | "mcp_approvers"): string[] {
  return world.env.DB.rows<{ email: string }>(`SELECT DISTINCT email FROM ${table} ORDER BY email`).map((row) => row.email);
}

describe("after an email leaves the allowlist", () => {
  it("the cron revokes its clients and ends its sessions, and adding it back restores neither", async () => {
    const friend = await approveNewClient(FRIEND);
    await callMcp(world.env, friend.accessToken);
    world.env.ALLOWED_EMAILS = OWNER;

    await runCron();
    const afterOneRun = { grants: countGrants(), sessions: readEmails("sessions") };
    await runCron();
    const left = { grants: countGrants(), usage: readEmails("mcp_client_usage"), approvers: readEmails("mcp_approvers"), sessions: readEmails("sessions") };
    world.env.ALLOWED_EMAILS = `${OWNER}, ${FRIEND}`;

    expect(afterOneRun).toEqual({ grants: 0, sessions: [OWNER] });
    expect(left).toEqual({ grants: 0, usage: [], approvers: [], sessions: [OWNER] });
    expect(await callMcp(world.env, friend.accessToken)).toBe(401);
    expect(await isSignedIn(friend.cookie)).toBe(false);
  });

  it("other people's clients and sessions keep working", async () => {
    const owner = await approveNewClient(OWNER);
    await approveNewClient(FRIEND);
    // Written differently from how it was approved: still the same person.
    world.env.ALLOWED_EMAILS = " Owner@Example.com ";

    await runCron();

    expect(countGrants()).toBe(1);
    expect(await callMcp(world.env, owner.accessToken)).toBe(200);
    expect(await isSignedIn(owner.cookie)).toBe(true);
  });

  it("access is refused before the cron has run", async () => {
    const friend = await approveNewClient(FRIEND);
    world.env.ALLOWED_EMAILS = OWNER;

    expect(await callMcp(world.env, friend.accessToken)).toBe(403);
    expect(await isSignedIn(friend.cookie)).toBe(false);
  });

  it("an approval written back during the clean-up is revoked by the next run", async () => {
    await approveNewClient(FRIEND);
    world.env.ALLOWED_EMAILS = OWNER;
    const { entries } = world.env.OAUTH_KV as unknown as FakeKV;
    const [key, grant] = [...entries].find(([name]) => name.startsWith("grant:"))!;
    await runCron();
    // As a token renewal that read the grant before it was revoked would do.
    entries.set(key, grant);

    await runCron();
    await runCron();

    expect(countGrants()).toBe(0);
    expect(readEmails("mcp_approvers")).toEqual([]);
  });

  it("their Activity stays", async () => {
    await approveNewClient(FRIEND);
    world.env.ALLOWED_EMAILS = OWNER;
    const readActivity = () => world.env.DB.rows("SELECT * FROM activity ORDER BY id");
    const before = readActivity();

    await runCron();

    expect(before).not.toEqual([]);
    expect(readActivity()).toEqual(before);
  });

  it("their Posts and the Accounts they connected stay", async () => {
    const account = await world.connectBluesky("rye.bsky.social");
    await world.call("POST", "/api/posts", { text: "A draft", accountIds: [account.id], schedule: { kind: "draft" } });
    // The harness signed in as the owner, so here the owner is the one removed.
    world.env.ALLOWED_EMAILS = FRIEND;

    await runCron();

    expect(world.env.DB.rows("SELECT id FROM accounts")).toHaveLength(1);
    expect(world.env.DB.rows("SELECT id FROM posts")).toHaveLength(1);
  });

  it("the log says how many were cleaned up, not which", async () => {
    await approveNewClient(FRIEND);
    world.env.ALLOWED_EMAILS = OWNER;
    const lines: string[] = [];
    for (const method of ["log", "info", "warn", "error"] as const) vi.spyOn(console, method).mockImplementation((...parts) => void lines.push(parts.join(" ")));

    await runCron();

    expect(lines.filter((line) => line.includes("ALLOWED_EMAILS: 1 cleaned up"))).toHaveLength(1);
    expect(lines.join()).not.toContain(FRIEND);
  });

  it("a KV failure leaves the rest to the next run", async () => {
    await approveNewClient(FRIEND);
    await approveNewClient(FRIEND);
    world.env.ALLOWED_EMAILS = OWNER;
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(world.env.OAUTH_KV, "delete").mockRejectedValueOnce(new Error("KV is down"));

    // The run itself goes on: a KV outage mustn't stop Posts from publishing.
    await runCron();
    const afterFailure = { grants: countGrants() > 0, approvers: readEmails("mcp_approvers") };
    await runCron();

    // Everything is revoked by now; one more run makes sure and forgets the email.
    await runCron();

    expect(afterFailure).toEqual({ grants: true, approvers: [FRIEND] });
    expect(countGrants()).toBe(0);
    expect(readEmails("mcp_approvers")).toEqual([]);
  });
});

describe("the clean-up removes nothing", () => {
  it.each([
    ["missing", undefined],
    ["empty", ""],
    ["only commas", " , "],
    ["separated by semicolons", `${OWNER};${FRIEND}`],
    ["mistyped in one entry", `${OWNER}, friend-at-example`],
  ])("while ALLOWED_EMAILS is %s", async (_case, allowlist) => {
    await approveNewClient(FRIEND);
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    Object.assign(world.env, { ALLOWED_EMAILS: allowlist });

    await runCron();

    expect(countGrants()).toBe(1);
    expect(readEmails("sessions")).toContain(FRIEND);
  });

  it("and makes no KV calls when nobody was removed", async () => {
    await approveNewClient(OWNER);
    await approveNewClient(FRIEND);
    const calls = (["get", "getWithMetadata", "put", "list", "delete"] as const).map((method) => vi.spyOn(world.env.OAUTH_KV, method));

    await runCron();

    for (const call of calls) expect(call).not.toHaveBeenCalled();
  });
});

describe("who has approved a client", () => {
  it("is recorded before the approval, so a failure leaves no untracked approval", async () => {
    const clientId = await registerMcpClient(world.env);
    vi.spyOn(console, "error").mockImplementation(() => {});
    world.env.DB.failNext = /mcp_approvers/;

    const { consent } = await consentToMcpClient(world.env, world.network, clientId, FRIEND);

    expect(consent.status).toBe(500);
    expect(countGrants()).toBe(0);
  });

  it("also covers an old approval the upgrade couldn't find, once it is used", async () => {
    const friend = await approveNewClient(FRIEND);
    world.env.DB.sqlite.exec("DELETE FROM mcp_approvers");
    await callMcp(world.env, friend.accessToken);
    world.env.ALLOWED_EMAILS = OWNER;

    await runCron();

    expect(countGrants()).toBe(0);
    expect(readEmails("mcp_client_usage")).toEqual([]);
  });
});
