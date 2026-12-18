# Provider is renamed Connector, in a release that needs a new deployment

Status: accepted (2026-12-18)

## Context

Fanout called each social network integration a **Provider**. Claude, ChatGPT and most automation tools call the same idea a **connector**, so users already know that word. At the same time, YouTube support was removed: it was the only user of quota-unit Budgets, Pacific-midnight resets, per-post cost estimates, custom expiry warnings and options that point at an image.

## Decision

- **Provider** becomes **Connector** everywhere: code, HTTP routes (`/api/connectors`), MCP tools (`list_connectors`, `connectorId`), UI, docs and database names. **Provider App** becomes **Connector App**.
- The connected thing stays **Account**. One Connector has many Accounts, and users already say "account". "Connection" is on the glossary's avoid list.
- "Provider" stays only for **sign-in providers** (Google, GitHub) and the `workers-oauth-provider` library, where it is the standard word.
- There is **no backward compatibility**: old routes, tool names and fields are gone, with no aliases.
- The release needs a **new deployment with an empty database**. So migrations `0003`, `0004` and `0007` were edited in place (`provider_apps` → `connector_apps`, `provider_id` → `connector_id`, `*_by_provider` → `*_by_connector`) instead of adding a renaming migration. This breaks the "never edit a released migration" rule in CLAUDE.md **once, on purpose**. The rule applies again from this release on.

## Consequences

- An existing v2 deployment cannot upgrade in place: its database already ran the old migrations and keeps the old table and column names. Deploy fresh and connect the Accounts again.
- Saved YouTube Accounts, Posts and Budget rows have no meaning in the new release. A fresh database has none.
