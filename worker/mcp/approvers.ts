// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * Which emails have approved which AI clients, and revoking those clients once an email leaves the Allowlist.
 * Access is refused at once by the checks on every request; this makes sure it doesn't come back if the
 * email is ever allowed again.
 */
import type { OAuthHelpers } from "@cloudflare/workers-oauth-provider";
import { listAllGrants, toGrantUserId } from "./oauth-server";

/** Notes that an email approves a client. Call before creating the grant, so none goes untracked. */
export async function recordApprover(db: D1Database, email: string): Promise<void> {
  await db.prepare("INSERT INTO mcp_approvers (email) VALUES (?) ON CONFLICT (email) DO NOTHING").bind(email).run();
}

/** Whether an email's approval of a client still stands. Reads KV. */
export async function isClientApproved(helpers: OAuthHelpers, email: string, clientId: string): Promise<boolean> {
  const grants = await listAllGrants(helpers, await toGrantUserId(email));
  return grants.some((grant) => grant.clientId === clientId);
}

/**
 * Revokes every client approved by an email that isn't allowed any more; run from the cron. Returns the
 * emails whose clients it revoked.
 */
export async function revokeClientsOfRemovedEmails(db: D1Database, helpers: OAuthHelpers, allowedEmails: readonly string[]): Promise<string[]> {
  // Usage too: an approval from before mcp_approvers existed may only show up there, once it's used.
  const { results: removed } = await db
    .prepare("SELECT email FROM (SELECT email FROM mcp_approvers UNION SELECT email FROM mcp_client_usage) WHERE email NOT IN (SELECT value FROM json_each(?))")
    .bind(JSON.stringify(allowedEmails))
    .all<{ email: string }>();
  const revokedEmails: string[] = [];
  for (const { email } of removed) {
    try {
      const userId = await toGrantUserId(email);
      const grants = await listAllGrants(helpers, userId);
      // Revoking a grant deletes its tokens too.
      for (const grant of grants) await helpers.revokeGrant(grant.id, userId);
      if (grants.length > 0) {
        // Kept for one more run: an approval or token renewal under way can still write its grant back,
        // and a KV listing can miss a recent one.
        await recordApprover(db, email);
        await db.prepare("DELETE FROM mcp_client_usage WHERE email = ?").bind(email).run();
        revokedEmails.push(email);
      } else {
        await db.batch([
          db.prepare("DELETE FROM mcp_client_usage WHERE email = ?").bind(email),
          db.prepare("DELETE FROM mcp_approvers WHERE email = ?").bind(email),
        ]);
      }
    } catch (error) {
      // The rest of the cron run must go on: it also publishes Posts.
      console.error("Revoking the AI clients of a removed email failed; the next cron run tries again:", error);
    }
  }
  return revokedEmails;
}
