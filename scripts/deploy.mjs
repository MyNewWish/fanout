#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

// `npm run deploy`, and the deploy command the Deploy button sets up. Deploys wrangler.jsonc, adjusted
// for two cases wrangler can't handle by itself:
// - R2 isn't enabled on the account: deploy without the Media bucket, so uploads are off instead of the deploy failing.
// - The OAuth KV namespace already exists (an earlier deploy made it, then failed before the upload): reuse it.
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { buildCommand, findExistingKvName, findKvNamespaceId, GENERATED_CONFIG, isR2Disabled, removeR2Buckets, setKvNamespaceId } from "./setup-lib.mjs";

/**
 * Runs wrangler, captures its output and echoes it.
 * @param {string[]} args
 * @param {boolean} [isQuiet] don't echo (a lookup whose output is only parsed)
 */
function runWrangler(args, isQuiet = false) {
  const spawned = buildCommand("npx", ["wrangler", ...args]);
  const result = spawnSync(spawned.file, spawned.args, { shell: spawned.shell, encoding: "utf8", stdio: ["inherit", "pipe", "pipe"] });
  if (result.error) console.error(`Couldn't start wrangler: ${result.error.message}`);
  if (!isQuiet) {
    process.stdout.write(result.stdout ?? "");
    process.stderr.write(result.stderr ?? "");
  }
  return { status: result.status ?? 1, stdout: result.stdout ?? "", output: `${result.stdout ?? ""}${result.stderr ?? ""}` };
}

/**
 * Deploys `config`: wrangler.jsonc itself when unchanged, otherwise a generated copy.
 * @param {string} config
 * @param {string} original
 */
function deploy(config, original) {
  if (config === original) return runWrangler(["deploy"]);
  writeFileSync(GENERATED_CONFIG, config);
  return runWrangler(["deploy", "--config", GENERATED_CONFIG]);
}

const original = readFileSync("wrangler.jsonc", "utf8");
let config = original;

const listed = runWrangler(["r2", "bucket", "list"], true);
if (listed.status !== 0 && isR2Disabled(listed.output)) {
  console.log("R2 isn't enabled on this Cloudflare account: deploying without the Media bucket, so uploads are off. Enable R2, then build again to turn them on.");
  config = removeR2Buckets(config);
}
// Any other failure to list buckets: deploy as usual, so a real problem shows instead of uploads quietly going off.

let result = deploy(config, original);
const kvName = result.status !== 0 ? findExistingKvName(result.output) : null;
if (kvName) {
  const id = findKvNamespaceId(runWrangler(["kv", "namespace", "list"], true).stdout, kvName);
  if (id) {
    console.log(`\nReusing the existing KV namespace "${kvName}" (${id}) and deploying again.`);
    result = deploy(setKvNamespaceId(config, id), original);
  }
}
process.exit(result.status);
