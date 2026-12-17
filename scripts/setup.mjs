#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

// Guided setup from a terminal: deploys the Worker (wrangler creates the database, bucket and KV
// namespace), then saves the two secrets. Safe to run again: an existing ENCRYPTION_KEY is never
// replaced, and an empty answer keeps the current allowlist.
// Usage: npm run setup
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { command, parseEmailList, parseSecretNames, planSecrets } from "./setup-lib.mjs";

/**
 * Runs npm or npx. `input` goes to stdin: secrets are passed this way, never as arguments.
 * @param {string} bin
 * @param {string[]} args
 * @param {{ input?: string; capture?: boolean }} [options]
 */
function run(bin, args, { input, capture = false } = {}) {
  const c = command(bin, args);
  const r = spawnSync(c.file, c.args, {
    shell: c.shell,
    encoding: "utf8",
    input,
    stdio: [input !== undefined ? "pipe" : "inherit", capture ? "pipe" : "inherit", capture ? "pipe" : "inherit"],
  });
  if (r.error) console.error(`Couldn't start ${bin}: ${r.error.message}`);
  return { status: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

/**
 * @param {string[]} args
 * @param {{ input?: string; capture?: boolean }} [options]
 */
const wrangler = (args, options) => run("npx", ["wrangler", ...args], options);

/**
 * @param {number} n
 * @param {string} text
 */
function step(n, text) {
  console.log(`\n\x1b[32m${n}.\x1b[0m ${text}`);
}

async function main() {
  console.log("Fanout: setup\n");

  step(1, "Checking you're logged in to Cloudflare");
  const who = wrangler(["whoami"], { capture: true });
  if (who.status !== 0 || /not authenticated/i.test(who.stdout + who.stderr)) {
    console.log("Opening the Cloudflare login…");
    if (wrangler(["login"]).status !== 0) process.exit(1);
  }

  step(2, "Who may sign in? Type email addresses separated by commas. Leave empty to keep the current list.");
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const typed = (await rl.question("Allowed emails: ")).trim();
  rl.close();
  const emails = parseEmailList(typed);
  if (!emails.ok) {
    console.error(`"${emails.invalid}" isn't an email address. Run \`npm run setup\` again.`);
    process.exit(1);
  }

  step(3, "Building and deploying (creates the D1 database `fanout`, the R2 bucket `fanout-media` and a KV namespace)");
  if (run("npm", ["run", "build"]).status !== 0) process.exit(1);
  const deployed = wrangler(["deploy"], { capture: true });
  process.stdout.write(deployed.stdout);
  process.stderr.write(deployed.stderr);
  if (deployed.status !== 0) {
    if (/R2|10042/i.test(deployed.stdout + deployed.stderr)) {
      console.error(
        "\nR2 isn't enabled on this account yet. Open dash.cloudflare.com › R2 and enable it (it's $0 on the free tier, though Cloudflare asks for a card), then run `npm run setup` again.",
      );
    }
    process.exit(1);
  }
  const url = (deployed.stdout.match(/https:\/\/[^\s]+\.workers\.dev/) ?? [])[0];

  step(4, "Saving secrets");
  const listed = wrangler(["secret", "list", "--format", "json"], { capture: true });
  const plan = planSecrets({ existing: listed.status === 0 ? parseSecretNames(listed.stdout) : null, typedEmails: emails.value });
  if (!plan.ok) {
    if (plan.reason === "emails_needed") {
      console.error("\nThis is a first setup, so at least one email address is needed. Run `npm run setup` again.");
    } else {
      process.stderr.write(listed.stderr);
      console.error(
        "\nCouldn't read the Worker's current secrets, so none were changed (replacing an existing ENCRYPTION_KEY would disconnect every account). Run `npm run setup` again.",
      );
    }
    process.exit(1);
  }
  if (plan.allowedEmails === "typed") {
    if (wrangler(["secret", "put", "ALLOWED_EMAILS"], { input: emails.value }).status !== 0) process.exit(1);
  } else {
    console.log("Keeping your current allowed emails.");
  }
  if (plan.encryptionKey === "generate") {
    if (wrangler(["secret", "put", "ENCRYPTION_KEY"], { input: randomBytes(32).toString("base64") }).status !== 0) process.exit(1);
  } else {
    console.log("Keeping your existing ENCRYPTION_KEY (replacing it would disconnect every account).");
  }

  console.log(`\n\x1b[32mDone.\x1b[0m Open ${url ?? "your workers.dev URL"} to finish setting up sign-in.`);
  console.log("Update later with: git pull && npm install && npm run deploy");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
