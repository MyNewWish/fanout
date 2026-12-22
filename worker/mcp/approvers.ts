// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * Which emails have approved AI clients, and revoking those clients once an email leaves the Allowlist.
 * Access is refused at once by the checks on every request; this makes sure it doesn't come back if the
 * email is ever allowed again.
 */
import type { OAuthHelpers } from "@cloudflare/workers-oauth-provider";
import { toGrantUserId } from "./oauth-server";

/** Notes that an email approves a client. Call before creating the grant, so none goes untracked. */
export async function recordApprover(db: D1Database, email: string): Promise<void> {
  await db.prepare("INSERT INTO mcp_approvers (email) VALUES (?) ON CONFLICT (email) DO NOTHING").bind(email).run();
}

/** Revokes every client approved by an email that isn't allowed any more; run from the cron. */
export async function revokeRemovedApprovers(db: D1Database, helpers: OAuthHelpers, allowedEmails: readonly string[]): Promise<void> {
  // Usage too: an approval from before mcp_approvers existed may only show up there, once it's used.
  const { results: removed } = await db
    .prepare("SELECT email FROM (SELECT email FROM mcp_approvers UNION SELECT email FROM mcp_client_usage) WHERE email NOT IN (SELECT value FROM json_each(?))")
    .bind(JSON.stringify(allowedEmails))
    .all<{ email: string }>();
  let revokedCount = 0;
  for (const { email } of removed) {
    try {
      await revokeAllGrants(helpers, await toGrantUserId(email));
      // Last, so a failure above leaves the email to the next run.
      await db.batch([
        db.prepare("DELETE FROM mcp_client_usage WHERE email = ?").bind(email),
        db.prepare("DELETE FROM mcp_approvers WHERE email = ?").bind(email),
      ]);
      revokedCount++;
    } catch (error) {
      // The rest of the cron run must go on: it also publishes Posts.
      console.error("Revoking the AI clients of a removed email failed; the next cron run tries again:", error);
    }
  }
  if (revokedCount > 0) console.log(`Revoked the AI clients of ${revokedCount} ${revokedCount === 1 ? "email" : "emails"} no longer in ALLOWED_EMAILS.`);
}

/** Revokes every grant of one user; revoking a grant deletes its tokens too. */
async function revokeAllGrants(helpers: OAuthHelpers, userId: string): Promise<void> {
  // All pages are read first: deleting while paging could skip some.
  const grantIds: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await helpers.listUserGrants(userId, { cursor });
    grantIds.push(...page.items.map((grant) => grant.id));
    cursor = page.cursor;
  } while (cursor);
  for (const grantId of grantIds) await helpers.revokeGrant(grantId, userId);
}
