# 01: Interfaces for review

**What to build:** Define the rewrite's contracts as compiling TypeScript, so they can be reviewed before any UX or implementation work: the Provider interface (setup guide, Provider App fields, connect methods, token refresh, content limits, rate limits, options schema, publish step and its results), the domain types (Account, Post, Delivery, Media, events, notifications, budgets), the Worker environment, the internal API contract, the MCP tool schemas, the Notifier and the migration runner.

**Blocked by:** None (can start immediately)

**Status:** done (approved 2026-12-17)

- [x] All contracts compile under strict TypeScript
- [x] An example Provider implements the interface end to end, proving it is ergonomic and that a new provider needs nothing else
- [x] Type tests pin the important guarantees (options typed from the schema, step results exhaustive, MCP inputs typed)
- [x] MCP tool input schemas parse valid inputs and reject invalid ones; options schemas convert to JSON Schema for forms and MCP
- [x] A short review guide lists each decision and open question
- [x] The user reviews and approves the interfaces
