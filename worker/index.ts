// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * The Worker: its routes (see app.ts) behind the MCP OAuth provider, the 15-minute cron safety net, and
 * the Durable Object classes. Static assets are served by Cloudflare before the Worker runs, with the
 * same security headers (see web's `_headers`).
 */
import { deleteOldActivity } from "./activity/activity-log";
import { keepLoginsAlive } from "./accounts/token-refresh";
import { app } from "./app";
import { parseEmailList } from "./auth/allowlist";
import { deleteExpiredSessions, deleteSessionsOfRemovedEmails } from "./auth/sessions";
import { checkConfiguration, logConfigurationProblems } from "./config/configuration-checks";
import { isKeyMismatch } from "./config/key-check";
import { ensureMigrated } from "./db/migrate";
import type { Env } from "./env";
import { sweepMedia } from "./media/media-cleanup";
import { revokeClientsOfRemovedEmails } from "./mcp/approvers";
import { deleteExpiredIdempotencyKeys } from "./mcp/tool-handlers";
import { mcpApiHandler } from "./mcp/mcp-handler";
import { createCronOAuthHelpers, findOAuthServer } from "./mcp/oauth-server";
import { deleteOldRegistrationCounts, limitRegistration } from "./mcp/registration-limit";
import { createEmailNotifier } from "./notifications/email-notifier";
import { sendNotificationEmails } from "./notifications/send-notifications";
import { rearmLostDeliveries } from "./scheduler/run-delivery";

export { AccountObject } from "./scheduler/account-object";
export { DeliveryObject } from "./scheduler/delivery-object";

/**
 * The Worker's entry: Cloudflare requires it as the default export. Requests pass through the MCP
 * OAuth provider, which serves discovery, tokens and /mcp, and hands everything else to the app.
 */
export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    // Before the provider, which would write the new client to KV; its own registration hook gets no Env.
    const refusal = await limitRegistration(request, env);
    return refusal ?? findOAuthServer(new URL(request.url).origin, app, mcpApiHandler).fetch(request, env, ctx);
  },
  async scheduled(_controller, env) {
    // The key check reads the settings table, so migrate first when there is a database at all.
    if (env.DB) await ensureMigrated(env.DB);
    const problems = await checkConfiguration(env);
    logConfigurationProblems(problems, { isEveryRun: true });
    if (problems.some((problem) => problem.variable === "DB")) return;
    // With a key that can't read saved logins, only the steps that decrypt are skipped: the mismatch
    // Notification must still be emailed.
    const canDecrypt = !problems.some(isKeyMismatch);
    const now = Date.now();
    await deleteExpiredSessions(env.DB, now);
    await deleteExpiredIdempotencyKeys(env.DB, now);
    await deleteOldActivity(env.DB, now);
    await deleteOldRegistrationCounts(env.DB, now);
    // A mistyped Allowlist must not disconnect everyone.
    if (!problems.some((problem) => problem.variable === "ALLOWED_EMAILS")) {
      const allowedEmails = parseEmailList(env.ALLOWED_EMAILS);
      const signedOutEmails = await deleteSessionsOfRemovedEmails(env.DB, allowedEmails);
      const revokedEmails = await revokeClientsOfRemovedEmails(env.DB, createCronOAuthHelpers(env, app, mcpApiHandler), allowedEmails);
      const removedCount = new Set([...signedOutEmails, ...revokedEmails]).size;
      if (removedCount > 0) console.log(`Ended the sessions and AI clients of emails no longer in ALLOWED_EMAILS: ${removedCount} cleaned up.`);
    }
    if (canDecrypt) await rearmLostDeliveries(env, now);
    await sweepMedia(env, now);
    if (canDecrypt) await keepLoginsAlive(env, now);
    // Last, so Notifications raised by this run's renewals are counted.
    await sendNotificationEmails(env, createEmailNotifier(env), now);
  },
} satisfies ExportedHandler<Env>;
