// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

// The guided setup's decisions (scripts/setup-lib.mjs).
import { describe, expect, it } from "vitest";
import { buildCommand, parseEmailList, parseSecretNames, planSecrets } from "./setup-lib.mjs";

describe("planSecrets", () => {
  it("first setup: writes the typed emails and generates the encryption key", () => {
    expect(planSecrets({ existingSecretNames: new Set(), typedEmails: "ana@example.com" })).toEqual({
      ok: true,
      allowedEmails: "typed",
      encryptionKey: "generate",
    });
  });

  it("first setup with no emails typed: stops, because nobody could sign in", () => {
    expect(planSecrets({ existingSecretNames: new Set(), typedEmails: "" })).toEqual({ ok: false, reason: "emails_needed" });
  });

  it("re-run: never replaces an existing ENCRYPTION_KEY", () => {
    const existing = new Set(["ALLOWED_EMAILS", "ENCRYPTION_KEY"]);
    expect(planSecrets({ existingSecretNames: existing, typedEmails: "ana@example.com, ben@example.com" })).toEqual({
      ok: true,
      allowedEmails: "typed",
      encryptionKey: "keep",
    });
  });

  it("re-run with no emails typed keeps the current allowlist", () => {
    const existing = new Set(["ALLOWED_EMAILS", "ENCRYPTION_KEY"]);
    expect(planSecrets({ existingSecretNames: existing, typedEmails: "" })).toEqual({ ok: true, allowedEmails: "keep", encryptionKey: "keep" });
  });

  it("changes nothing when the current secrets can't be read", () => {
    expect(planSecrets({ existingSecretNames: null, typedEmails: "ana@example.com" })).toEqual({ ok: false, reason: "secrets_unreadable" });
  });
});

describe("parseEmailList", () => {
  it("trims, lower-cases and joins the addresses with commas", () => {
    expect(parseEmailList(" Ana@Example.com,ben@example.com  ")).toEqual({ ok: true, value: "ana@example.com,ben@example.com" });
  });

  it("names the first entry that isn't an email address", () => {
    expect(parseEmailList("ana@example.com, ben")).toEqual({ ok: false, invalid: "ben" });
  });
});

describe("parseSecretNames", () => {
  it("reads wrangler's JSON, even with log lines around it", () => {
    const out = 'banner\n[\n  { "name": "ALLOWED_EMAILS", "type": "secret_text" },\n  { "name": "ENCRYPTION_KEY", "type": "secret_text" }\n]\n';
    expect(parseSecretNames(out)).toEqual(new Set(["ALLOWED_EMAILS", "ENCRYPTION_KEY"]));
    expect(parseSecretNames("[]")).toEqual(new Set());
  });

  it("returns null for output it can't read", () => {
    expect(parseSecretNames("")).toBeNull();
    expect(parseSecretNames("✘ [ERROR] not authenticated")).toBeNull();
    expect(parseSecretNames("[not json")).toBeNull();
  });
});

describe("buildCommand", () => {
  it("runs npm and npx directly on macOS and Linux", () => {
    expect(buildCommand("npx", ["wrangler", "deploy"], "linux")).toEqual({ file: "npx", args: ["wrangler", "deploy"], shell: false });
  });

  it("goes through the shell on Windows, where npm and npx are .cmd shims", () => {
    expect(buildCommand("npx", ["wrangler", "deploy"], "win32")).toEqual({ file: "npx wrangler deploy", args: [], shell: true });
  });
});
