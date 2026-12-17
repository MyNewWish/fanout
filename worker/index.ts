// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * The Worker: the API under /api (later also sign-in, OAuth callbacks, MCP and media), the 15-minute
 * cron safety net, and the Durable Object classes. Static assets are served by Cloudflare before the
 * Worker runs, with the same security headers (see web's `_headers`).
 */
import { Hono } from "hono";
import { ensureMigrated } from "./db/migrate";
import type { Env } from "./env";
import { errorResponse } from "./http/errors";
import { securityHeaders } from "./http/security-headers";

export { AccountObject } from "./scheduler/account-object";
export { DeliveryObject } from "./scheduler/delivery-object";

const app = new Hono<{ Bindings: Env }>();

app.use(securityHeaders());
app.use(async (c, next) => {
  try {
    await ensureMigrated(c.env.DB);
  } catch (error) {
    console.error("migrations failed", error);
    return errorResponse("internal", "The database isn't ready. Try again in a moment.");
  }
  await next();
});

app.notFound(() => errorResponse("not_found", "No such route."));
app.onError((error) => {
  console.error(error);
  return errorResponse("internal", "Something went wrong.");
});

export default {
  fetch: app.fetch,
  async scheduled(_controller, env) {
    await ensureMigrated(env.DB);
  },
} satisfies ExportedHandler<Env>;
