// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

import { describe, expect, it, vi } from "vitest";
import { createMigrationRunner } from "./db/migrate";
import { MIGRATIONS } from "./db/migration-list";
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

    expect(readAppliedMigrations(env.DB)).toEqual(["0001_initial.sql", "0002_sign_in.sql", "0003_accounts.sql", "0004_posts.sql", "0005_media.sql", "0006_retries.sql", "0007_budgets.sql", "0008_mcp.sql", "0009_activity.sql"]);
    expect(readTableNames(env.DB)).toContain("settings");
  });

  it("brings a v0.1.0 database up to date, adding the activity table", async () => {
    const worker = await loadWorker();
    const env = createFakeEnv();
    // v0.1.0 shipped migrations 1 to 8.
    await createMigrationRunner(env.DB, MIGRATIONS.filter((m) => m.version <= 8)).apply();

    const response = await worker.fetch(buildRequest("/api/setup"), env, createFakeContext());

    expect(response.status).toBe(200);
    expect(readAppliedMigrations(env.DB).at(-1)).toBe("0009_activity.sql");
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

  it("runs each migration once when several isolates get their first request at the same time", async () => {
    const env = createFakeEnv();
    const isolates = [await loadWorker(), await loadWorker(), await loadWorker()];
    const requests = isolates.flatMap((worker) => [
      worker.fetch(buildRequest("/api/setup"), env, createFakeContext()),
      worker.fetch(buildRequest("/api/session"), env, createFakeContext()),
    ]);

    const responses = await Promise.all(requests);

    expect(responses.map((r) => r.status)).toEqual([200, 200, 200, 200, 200, 200]);
    expect(readAppliedMigrations(env.DB)).toEqual(["0001_initial.sql", "0002_sign_in.sql", "0003_accounts.sql", "0004_posts.sql", "0005_media.sql", "0006_retries.sql", "0007_budgets.sql", "0008_mcp.sql", "0009_activity.sql"]);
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
    expect(readAppliedMigrations(env.DB)).toEqual(["0001_initial.sql", "0002_sign_in.sql", "0003_accounts.sql", "0004_posts.sql", "0005_media.sql", "0006_retries.sql", "0007_budgets.sql", "0008_mcp.sql", "0009_activity.sql"]);
  });

  it("applies migrations from the cron safety net too", async () => {
    const worker = await loadWorker();
    const env = createFakeEnv();

    const cron = { cron: "*/15 * * * *", scheduledTime: 0, noRetry: () => {} } as unknown as ScheduledController;

    await worker.scheduled(cron, env);

    expect(readAppliedMigrations(env.DB)).toEqual(["0001_initial.sql", "0002_sign_in.sql", "0003_accounts.sql", "0004_posts.sql", "0005_media.sql", "0006_retries.sql", "0007_budgets.sql", "0008_mcp.sql", "0009_activity.sql"]);
  });
});
