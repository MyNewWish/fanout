#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

// `npm run deploy` (and `npm run deploy -- --env r2` or `--env r2andemail`, see wrangler.jsonc): runs
// `wrangler deploy` with the arguments given, and when wrangler stops because the OAuth KV namespace already
// exists (an earlier deploy made it, then failed before the upload), reuses that namespace and deploys again.
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { buildCommand, findExistingKvName, findKvNamespaceId, GENERATED_CONFIG, setKvNamespaceId } from "./setup-lib.mjs";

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

const extraArgs = process.argv.slice(2);
let result = runWrangler(["deploy", ...extraArgs]);
const kvName = result.status !== 0 ? findExistingKvName(result.output) : null;
if (kvName) {
  const id = findKvNamespaceId(runWrangler(["kv", "namespace", "list"], true).stdout, kvName);
  if (id) {
    console.log(`\nReusing the existing KV namespace "${kvName}" (${id}) and deploying again.`);
    writeFileSync(GENERATED_CONFIG, setKvNamespaceId(readFileSync("wrangler.jsonc", "utf8"), id));
    result = runWrangler(["deploy", "--config", GENERATED_CONFIG, ...extraArgs]);
  }
}
process.exit(result.status);
