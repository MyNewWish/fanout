// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

import { describe, expect, it, vi } from "vitest";
import initialSql from "../migrations/0001_initial.sql";
import signInSql from "../migrations/0002_sign_in.sql";
import accountsSql from "../migrations/0003_accounts.sql";
import postsSql from "../migrations/0004_posts.sql";
import mediaSql from "../migrations/0005_media.sql";
import retriesSql from "../migrations/0006_retries.sql";
import budgetsSql from "../migrations/0007_budgets.sql";
import mcpSql from "../migrations/0008_mcp.sql";
import activitySql from "../migrations/0009_activity.sql";
import { createFakeContext, createFakeEnv, type FakeD1 } from "./testing/fake-env";

/** A fresh copy of the Worker module, as a new isolate would load it after a deploy. */
async function loadWorker() {
  vi.resetModules();
  return (await import("./index")).default;
}

function buildRequest(path: string): Request {
  return new Request(`https://fanout.example.workers.dev${path}`);
}

function readAppliedMigrations(db: FakeD1): string[] {
  return db.rows<{ name: string }>("SELECT name FROM d1_migrations ORDER BY id").map((r) => r.name);
}

function readTableNames(db: FakeD1): string[] {
  return db
    .rows<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .map((r) => r.name);
}

/** Every migration's file name, in order. */
const ALL_MIGRATIONS = [
  "0001_initial.sql",
  "0002_sign_in.sql",
  "0003_accounts.sql",
  "0004_posts.sql",
  "0005_media.sql",
  "0006_retries.sql",
  "0007_budgets.sql",
  "0008_mcp.sql",
  "0009_activity.sql",
  "0010_client_registrations.sql",
  "0011_mcp_approvers.sql",
];

/** v0.1.0's migration files, as it shipped them. */
const V0_1_0_MIGRATIONS: [string, string][] = [
  ["0001_initial.sql", initialSql],
  ["0002_sign_in.sql", signInSql],
  ["0003_accounts.sql", accountsSql],
  ["0004_posts.sql", postsSql],
  ["0005_media.sql", mediaSql],
  ["0006_retries.sql", retriesSql],
  ["0007_budgets.sql", budgetsSql],
  ["0008_mcp.sql", mcpSql],
];

/** Sets up the database as an earlier release left it: its migration files applied and recorded, as wrangler would. */
function seedReleasedSchema(db: FakeD1, migrations: [string, string][]): void {
  db.sqlite.exec("CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)");
  for (const [name, sql] of migrations) {
    db.sqlite.exec(sql);
    db.sqlite.prepare("INSERT INTO d1_migrations (name) VALUES (?)").run(name);
  }
}

describe("the Worker", () => {
  it("answers an unknown route with a not_found error and the security headers", async () => {
    const worker = await loadWorker();
    const response = await worker.fetch(buildRequest("/auth/nothing-here"), createFakeEnv(), createFakeContext());

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: { code: "not_found", message: "No such route.", field: null } });
    expect(response.headers.get("content-security-policy")).toContain("default-src 'self'");
    expect(response.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(response.headers.get("strict-transport-security")).toBe("max-age=31536000; includeSubDomains");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
  });

  it("applies the bundled migrations on the first request and records each one", async () => {
    const worker = await loadWorker();
    const env = createFakeEnv();

    await worker.fetch(buildRequest("/api/setup"), env, createFakeContext());

    expect(readAppliedMigrations(env.DB)).toEqual(ALL_MIGRATIONS);
    expect(readTableNames(env.DB)).toContain("settings");
  });

  it("brings a v0.1.0 database up to date, adding the activity table", async () => {
    const worker = await loadWorker();
    const env = createFakeEnv();
    seedReleasedSchema(env.DB, V0_1_0_MIGRATIONS);

    const response = await worker.fetch(buildRequest("/api/setup"), env, createFakeContext());

    expect(response.status).toBe(200);
    expect(readAppliedMigrations(env.DB).at(-1)).toBe(ALL_MIGRATIONS.at(-1));
    expect(readTableNames(env.DB)).toContain("activity");
  });

  it("does not touch the schema again on later requests", async () => {
    const worker = await loadWorker();
    const env = createFakeEnv();
    await worker.fetch(buildRequest("/api/setup"), env, createFakeContext());
    env.DB.failNext = /d1_migrations/;

    const response = await worker.fetch(buildRequest("/api/session"), env, createFakeContext());

    expect(response.status).toBe(200);
    expect(env.DB.failNext).not.toBeNull();
  });

  it("finds who approved AI clients before the upgrade: those who used one, and those in Activity", async () => {
    const worker = await loadWorker();
    const env = createFakeEnv();
    seedReleasedSchema(env.DB, [...V0_1_0_MIGRATIONS, ["0009_activity.sql", activitySql]]);
    env.DB.sqlite.exec("INSERT INTO mcp_client_usage (email, client_id, last_used_at) VALUES ('used@example.com', 'c', 1), ('both@example.com', 'c', 1)");
    const insertActivity = env.DB.sqlite.prepare("INSERT INTO activity (at, email, via, action, outcome) VALUES (1, ?, 'dashboard', ?, 'ok')");
    insertActivity.run("both@example.com", "mcp_client_approve");
    insertActivity.run("approved@example.com", "mcp_client_approve");
    insertActivity.run("denied@example.com", "mcp_client_deny");

    await worker.fetch(buildRequest("/api/setup"), env, createFakeContext());

    expect(env.DB.rows("SELECT email FROM mcp_approvers ORDER BY email")).toEqual([{ email: "approved@example.com" }, { email: "both@example.com" }, { email: "used@example.com" }]);
  });

  it("runs each migration once when several isolates get their first request at the same time", async () => {
    const env = createFakeEnv();
    const isolates = [await loadWorker(), await loadWorker(), await loadWorker()];
    const requests = isolates.flatMap((worker) => [
      worker.fetch(buildRequest("/api/setup"), env, createFakeContext()),
      worker.fetch(buildRequest("/api/session"), env, createFakeContext()),
    ]);

    const responses = await Promise.all(requests);

    expect(responses.map((r) => r.status)).toEqual([200, 200, 200, 200, 200, 200]);
    expect(readAppliedMigrations(env.DB)).toEqual(ALL_MIGRATIONS);
  });

  it("refuses a Fanout v2 database and says to delete it", async () => {
    const worker = await loadWorker();
    const env = createFakeEnv();
    env.DB.sqlite.exec("CREATE TABLE provider_apps (provider_id TEXT PRIMARY KEY)");

    const response = await worker.fetch(buildRequest("/api/setup"), env, createFakeContext());

    expect(response.status).toBe(500);
    expect(((await response.json()) as { error: { message: string } }).error.message).toMatch(/from Fanout v2.*delete the D1 database named "fanout"/);
    expect(readTableNames(env.DB)).not.toContain("connector_apps");
  });

  it("answers 500 while the database is unreachable and migrates on the next request", async () => {
    const worker = await loadWorker();
    const env = createFakeEnv();
    env.DB.failNext = /d1_migrations/;

    const failed = await worker.fetch(buildRequest("/api/setup"), env, createFakeContext());
    const next = await worker.fetch(buildRequest("/api/setup"), env, createFakeContext());

    expect(failed.status).toBe(500);
    expect(await failed.json()).toEqual({
      error: { code: "internal", message: "The database isn't ready. Try again in a moment.", field: null },
    });
    expect(next.status).toBe(200);
    expect(readAppliedMigrations(env.DB)).toEqual(ALL_MIGRATIONS);
  });

  it("applies migrations from the cron safety net too", async () => {
    const worker = await loadWorker();
    const env = createFakeEnv();

    const cron = { cron: "*/15 * * * *", scheduledTime: 0, noRetry: () => {} } as unknown as ScheduledController;

    await worker.scheduled(cron, env);

    expect(readAppliedMigrations(env.DB)).toEqual(ALL_MIGRATIONS);
  });
});
