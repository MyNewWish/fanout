// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * /mcp: the MCP server over Streamable HTTP, stateless (a fresh server per request, nothing kept
 * between calls). workers-oauth-provider has already checked the bearer token; this checks the email
 * that approved the client is still allowed, notes when the client was last used, and serves the tools.
 */
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { isEmailAllowed } from "../auth/allowlist";
import { ensureMigrated } from "../db/migrate";
import type { Env } from "../env";
import { createErrorResponse } from "../http/errors";
import { PROVIDERS } from "../providers/registry";
import type { McpProps } from "./oauth-server";
import { TOOL_HANDLERS, ToolError, type ToolContext } from "./tool-handlers";
import { buildMcpTools, MCP_TOOL_NAMES } from "./tools";

/** Last-used times are written at most this often per client, to spare D1 writes. */
const USAGE_WRITE_INTERVAL_MS = 3_600_000;

const SERVER_INFO = { name: "fanout", title: "Fanout", version: "1.0.0" };
const INSTRUCTIONS =
  "Fanout posts to the user's social accounts. Call list_accounts for account ids, create_media_upload then PUT the file for media, and create_post to draft, schedule or publish. " +
  "When a result has needsBrowser, show the user its url: they must finish that step in the Fanout dashboard.";

/** Builds the server for one request, with every tool bound to this caller. */
function buildServer(ctx: ToolContext): McpServer {
  const server = new McpServer(SERVER_INFO, { instructions: INSTRUCTIONS });
  const tools = buildMcpTools(PROVIDERS);
  for (const name of MCP_TOOL_NAMES) {
    const tool = tools[name];
    const run = TOOL_HANDLERS[name] as (ctx: ToolContext, input: unknown) => Promise<unknown>;
    server.registerTool(name, { title: tool.title, description: tool.description, inputSchema: tool.input, annotations: { title: tool.title, ...tool.annotations } }, (async (input: unknown) => {
      try {
        const result = await run(ctx, input);
        return { content: [{ type: "text" as const, text: JSON.stringify(result) }] };
      } catch (error) {
        if (error instanceof ToolError) return { isError: true, content: [{ type: "text" as const, text: error.message }] };
        throw error;
      }
    }) as never);
  }
  return server;
}

/** Notes that a client was used, at most once an hour. */
async function recordUsage(env: Env, email: string, clientId: string, now: number): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO mcp_client_usage (email, client_id, last_used_at) VALUES (?1, ?2, ?3)
     ON CONFLICT (email, client_id) DO UPDATE SET last_used_at = ?3 WHERE last_used_at <= ?4`,
  )
    .bind(email, clientId, now, now - USAGE_WRITE_INTERVAL_MS)
    .run();
}

/** The handler workers-oauth-provider calls for /mcp with a valid token. */
export const mcpApiHandler = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext & { props?: McpProps; auth?: { clientId?: string } }): Promise<Response> {
    const email = ctx.props?.email;
    // The allowlist is checked on every call: removing an email cuts off its clients too.
    if (!email || !isEmailAllowed(env, email)) return createErrorResponse("forbidden", "The email that approved this client is no longer allowed to use Fanout.");
    await ensureMigrated(env.DB);
    if (ctx.auth?.clientId) await recordUsage(env, email, ctx.auth.clientId, Date.now());
    const toolContext: ToolContext = { env, origin: new URL(request.url).origin, email };
    return createMcpHandler(() => buildServer(toolContext)).fetch(request);
  },
};
