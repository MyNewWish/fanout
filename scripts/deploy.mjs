#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

// `npm run deploy`, and the deploy command the Deploy button sets up: deploys with the R2 bucket when
// R2 is enabled on the account, and without it (no uploads) when it isn't, so a deploy never fails on R2.
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { buildCommand, isR2Disabled, NO_MEDIA_CONFIG, removeR2Buckets } from "./setup-lib.mjs";

/**
 * Runs wrangler; captured output is also echoed.
 * @param {string[]} args
 * @param {boolean} shouldCapture
 */
function runWrangler(args, shouldCapture) {
  const spawned = buildCommand("npx", ["wrangler", ...args]);
  const result = spawnSync(spawned.file, spawned.args, { shell: spawned.shell, encoding: "utf8", stdio: ["inherit", shouldCapture ? "pipe" : "inherit", shouldCapture ? "pipe" : "inherit"] });
  if (result.error) console.error(`Couldn't start wrangler: ${result.error.message}`);
  return { status: result.status ?? 1, output: `${result.stdout ?? ""}${result.stderr ?? ""}` };
}

const listed = runWrangler(["r2", "bucket", "list"], true);
const args = ["deploy"];
if (listed.status !== 0 && isR2Disabled(listed.output)) {
  console.log("R2 isn't enabled on this Cloudflare account: deploying without the Media bucket, so uploads are off. Enable R2, then build again to turn them on.");
  writeFileSync(NO_MEDIA_CONFIG, removeR2Buckets(readFileSync("wrangler.jsonc", "utf8")));
  args.push("--config", NO_MEDIA_CONFIG);
}
// Any other failure to list buckets: deploy as usual, so a real problem shows instead of uploads quietly going off.
process.exit(runWrangler(args, false).status);
