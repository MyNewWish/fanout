// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * The Worker's routes: sign-in under /auth, the API under /api, networks' sign-ins under /oauth, media,
 * and MCP approval. Kept out of the entry module, whose named exports Cloudflare treats as entrypoints.
 */
import { Hono } from "hono";
import { attachActor } from "./activity/activity-log";
import { accountRoutes } from "./api/account-routes";
import { activityRoutes } from "./api/activity-routes";
import { buildBootstrap } from "./api/bootstrap";
import { budgetRoutes } from "./api/budget-routes";
import { connectCallbackRoutes } from "./api/connect-callback-routes";
import { connectorRoutes } from "./api/connector-routes";
import { mediaApiRoutes, mediaLinkRoutes } from "./api/media-routes";
import { notificationRoutes } from "./api/notification-routes";
import { postRoutes } from "./api/post-routes";
import { publicRoutes } from "./api/public-routes";
import { settingsRoutes } from "./api/settings-routes";
import { authRoutes } from "./auth/routes";
import { requireSession } from "./auth/sessions";
import { KeyMismatchError } from "./config/key-check";
import { ensureMigrated, OldDatabaseError } from "./db/migrate";
import type { AppEnv } from "./http/app-env";
import { createErrorResponse } from "./http/errors";
import { requireSameOrigin } from "./http/same-origin";
import { addSecurityHeaders } from "./http/security-headers";
import { authorizeRoutes, mcpClientRoutes } from "./mcp/authorize-routes";

/** The Worker's routes; worker/index.ts serves them behind the MCP OAuth provider. Tests list them to check each is guarded. */
export const app = new Hono<AppEnv>();

app.use(addSecurityHeaders());
app.use(async (c, next) => {
  // Without D1 there's nothing to migrate; the setup page names the missing binding.
  if (!c.env.DB) return next();
  try {
    await ensureMigrated(c.env.DB);
  } catch (error) {
    console.error("migrations failed", error);
    if (error instanceof OldDatabaseError) return createErrorResponse("internal", error.message);
    return createErrorResponse("internal", "The database isn't ready. Try again in a moment.");
  }
  await next();
});

app.route("/auth", authRoutes);
// Public, but only with a valid signed link.
app.route("/media", mediaLinkRoutes);
// A network's sign-in returns here when connecting an Account.
app.route("/oauth", connectCallbackRoutes);
// An MCP client's sign-in starts here; the dashboard asks for approval.
app.route("/", authorizeRoutes);

app.use("/api/*", requireSameOrigin());
app.route("/api", publicRoutes);

/** Every route below needs a signed-in user, and records Activity under that user. */
const signedIn = new Hono<AppEnv>();
signedIn.use(requireSession());
signedIn.use(attachActor());
signedIn.get("/bootstrap", async (c) => c.json(await buildBootstrap(c.env, c.get("email"), new URL(c.req.url).origin)));
signedIn.route("/connectors", connectorRoutes);
signedIn.route("/accounts", accountRoutes);
signedIn.route("/posts", postRoutes);
signedIn.route("/settings", settingsRoutes);
signedIn.route("/media", mediaApiRoutes);
signedIn.route("/notifications", notificationRoutes);
signedIn.route("/budgets", budgetRoutes);
signedIn.route("/activity", activityRoutes);
signedIn.route("/", mcpClientRoutes);
app.route("/api", signedIn);

app.notFound(() => createErrorResponse("not_found", "No such route."));
app.onError((error) => {
  if (error instanceof KeyMismatchError) return createErrorResponse("key_mismatch", error.message);
  console.error(error);
  return createErrorResponse("internal", "Something went wrong.");
});
