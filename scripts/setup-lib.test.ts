// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

// The guided setup's decisions (scripts/setup-lib.mjs).
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  buildCommand,
  findExistingKvName,
  findKvNamespaceId,
  generateKey,
  parseEmailList,
  parseSecretNames,
  planSecrets,
  setKvNamespaceId,
} from "./setup-lib.mjs";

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

describe("generateKey", () => {
  it("makes a base64 ENCRYPTION_KEY of 32 random bytes, different each time", () => {
    const key = generateKey();
    expect(key).toMatch(/^[A-Za-z0-9+/]{43}=$/);
    expect(Buffer.from(key, "base64")).toHaveLength(32);
    expect(generateKey()).not.toBe(key);
  });

  it("npm run generate-key prints one key and nothing else", () => {
    const script = fileURLToPath(new URL("./generate-key.mjs", import.meta.url));
    const output = execFileSync(process.execPath, [script], { encoding: "utf8" });
    expect(output).toMatch(/^[A-Za-z0-9+/]{43}=\n$/);
  });
});

describe("wrangler.jsonc environments", () => {
  // Whole-line comments only, so dropping them leaves JSON.
  const config = JSON.parse(
    readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8")
      .split("\n")
      .filter((line) => !line.trim().startsWith("//"))
      .join("\n"),
  );
  const bindings = { d1_databases: config.d1_databases, kv_namespaces: config.kv_namespaces, durable_objects: config.durable_objects };

  it("deploys by default without R2 or email, so it works on any account", () => {
    expect(config.r2_buckets).toBeUndefined();
    expect(config.send_email).toBeUndefined();
  });

  it("repeats every top-level binding in r2 and r2andemail, under the same Worker name", () => {
    const media = [{ binding: "MEDIA", bucket_name: "fanout-media" }];

    expect(config.env.r2).toEqual({ name: config.name, ...bindings, r2_buckets: media });
    expect(config.env.r2andemail).toEqual({ name: config.name, ...bindings, r2_buckets: media, send_email: [{ name: "EMAIL" }] });
  });
});

describe("reusing a KV namespace an earlier deploy created", () => {
  const refusal = `✘ [ERROR] Couldn't provision KV Namespace binding "OAUTH_KV" for Worker "fanout".\n  The KV Namespace "fanout-oauth-kv" already exists. A previous deploy may have created it before the Worker upload failed.`;

  it("finds the namespace name in wrangler's refusal, and nothing in other errors", () => {
    expect(findExistingKvName(refusal)).toBe("fanout-oauth-kv");
    expect(findExistingKvName("✘ [ERROR] Authentication error [code: 10000]")).toBeNull();
  });

  it("finds its id in the namespace list", () => {
    const listed = 'Some banner\n[{ "id": "aaa", "title": "other" }, { "id": "bbb", "title": "fanout-oauth-kv" }]';

    expect(findKvNamespaceId(listed, "fanout-oauth-kv")).toBe("bbb");
    expect(findKvNamespaceId(listed, "missing")).toBeNull();
    expect(findKvNamespaceId("not json", "fanout-oauth-kv")).toBeNull();
  });

  it("points every OAUTH_KV binding in the real wrangler.jsonc at it", () => {
    const config = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");

    // The top level and both environments.
    expect(setKvNamespaceId(config, "bbb").split('{ "binding": "OAUTH_KV", "id": "bbb" }')).toHaveLength(4);
    expect(() => setKvNamespaceId("{}", "bbb")).toThrow();
  });
});
