# 20: Remote MCP server with OAuth

**What to build:** OAuth 2.1 server (both client-registration methods), all MCP tools, signed upload URLs, idempotency, MCP clients list with revoke.

**Blocked by:** 07, 09, 10, 11

**Status:** done (PR #15)

- [x] An MCP client can authorise and schedule a post
- [x] Revoked clients are refused

## Notes

- `@cloudflare/workers-oauth-provider` 1.5 provides OAuth: CIMD plus DCR, PKCE S256, and tokens bound to `/mcp`. There is one provider per request origin. Tokens last a day and grants slide over 30 days, which spares KV writes.
- `/authorize` hands off to the dashboard page `/connect-client`, which approves through `POST /api/mcp-consent` with fetch. A native form can't be used, because `form-action 'self'` would block the redirect. Grants are stored under a hash of the email, since codes carry the user id.
- MCP uses `@modelcontextprotocol/server` 2.4 `createMcpHandler`, stateless, with no Durable Object needed (spec re-verify item answered). The allowlist is re-checked on every call.
- The idempotency key is claimed before creating, and a refused call frees it. Upload URLs are signed and single-use. Last use is tracked in D1 at most once an hour.
- Verified with the official MCP client SDK at the Worker boundary, under wrangler dev (workerd), and in a browser (approval page and Settings).
