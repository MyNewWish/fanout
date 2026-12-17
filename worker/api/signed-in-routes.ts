// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/** Every /api route that needs a signed-in user, with the session and the Activity actor attached. */
import { Hono } from "hono";
import { attachActor } from "../activity/activity-log";
import { requireSession } from "../auth/sessions";
import type { AppEnv } from "../http/app-env";
import { mcpClientRoutes } from "../mcp/authorize-routes";
import { accountRoutes } from "./account-routes";
import { activityRoutes } from "./activity-routes";
import { buildBootstrap } from "./bootstrap";
import { budgetRoutes } from "./budget-routes";
import { mediaApiRoutes } from "./media-routes";
import { notificationRoutes } from "./notification-routes";
import { postRoutes } from "./post-routes";
import { providerRoutes } from "./provider-routes";
import { settingsRoutes } from "./settings-routes";

/** Mounted at /api. */
export const signedInRoutes = new Hono<AppEnv>();
signedInRoutes.use(requireSession());
signedInRoutes.use(attachActor());
signedInRoutes.get("/bootstrap", async (c) => c.json(await buildBootstrap(c.env, c.get("email"), new URL(c.req.url).origin)));
signedInRoutes.route("/providers", providerRoutes);
signedInRoutes.route("/accounts", accountRoutes);
signedInRoutes.route("/posts", postRoutes);
signedInRoutes.route("/settings", settingsRoutes);
signedInRoutes.route("/media", mediaApiRoutes);
signedInRoutes.route("/notifications", notificationRoutes);
signedInRoutes.route("/budgets", budgetRoutes);
signedInRoutes.route("/activity", activityRoutes);
signedInRoutes.route("/", mcpClientRoutes);
