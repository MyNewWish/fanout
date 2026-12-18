#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

// `npm run deploy`, and the deploy command the Deploy button sets up. Deploys wrangler.jsonc, adjusted
// for what wrangler and the Deploy button can't handle by themselves:
// - The Media bucket isn't in wrangler.jsonc (the Deploy button refuses R2 on accounts without it): deploy
//   wrangler.r2.jsonc when R2 is enabled; without R2, wrangler.jsonc, so uploads are off instead of the deploy failing.
// - The OAuth KV namespace already exists (an earlier deploy made it, then failed before the upload): reuse it.
// `node scripts/deploy.mjs --dev` runs `wrangler dev` with the bucket, which wrangler simulates locally.
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { buildCommand, findExistingKvName, findKvNamespaceId, GENERATED_CONFIG, isR2Disabled, setKvNamespaceId, R2_CONFIG } from "./setup-lib.mjs";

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

if (process.argv.includes("--dev")) {
  // wrangler simulates the bucket locally, so dev always has uploads.
  const spawned = buildCommand("npx", ["wrangler", "dev", "--config", R2_CONFIG]);
  process.exit(spawnSync(spawned.file, spawned.args, { shell: spawned.shell, stdio: "inherit" }).status ?? 1);
}

let configFile = "wrangler.jsonc";
const listed = runWrangler(["r2", "bucket", "list"], true);
if (listed.status === 0) {
  configFile = R2_CONFIG;
} else if (isR2Disabled(listed.output)) {
  console.log("R2 isn't enabled on this Cloudflare account: deploying without the Media bucket, so uploads are off. Enable R2, then build again to turn them on.");
} else {
  // Deploying without the bucket here would quietly unbind an existing one, so stop instead.
  process.stderr.write(listed.output);
  console.error("\nCouldn't check whether R2 is enabled (see above), so nothing was deployed. Fix that and build again.");
  process.exit(1);
}

let result = runWrangler(["deploy", "--config", configFile]);
const kvName = result.status !== 0 ? findExistingKvName(result.output) : null;
if (kvName) {
  const id = findKvNamespaceId(runWrangler(["kv", "namespace", "list"], true).stdout, kvName);
  if (id) {
    console.log(`\nReusing the existing KV namespace "${kvName}" (${id}) and deploying again.`);
    writeFileSync(GENERATED_CONFIG, setKvNamespaceId(readFileSync(configFile, "utf8"), id));
    result = runWrangler(["deploy", "--config", GENERATED_CONFIG]);
  }
}
process.exit(result.status);
