# 03: Record MCP tool calls

Spec: `../spec.md` (sections "Recording", "Further Notes" on the upload grant).

**What to build:** the MCP actor (grant email, client ID and name); one entry per state-changing tool call, chosen by the tool's read-only annotation; failed tool calls recorded as `failed` with the reason; the upload grant carries the actor's email and client ID under its signature, so an upload through the link is attributed to that client.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Each state-changing tool records an entry with `via = mcp` and the client's name; read-only tools record nothing
- [ ] A failed tool call records `failed` with its reason
- [ ] An upload through the upload link is attributed to the client that asked for it
