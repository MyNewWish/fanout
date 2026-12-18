# Remove YouTube, then rename Provider to Connector

Status: resolved

## Question

Should **Provider** be renamed to **Connector**, to match the word Claude, ChatGPT, Zapier and others use for "an integration you plug in"? And once a Connector is set up, what do we call the thing it creates?

## Step 0: remove YouTube support (do this first)

Removing YouTube first means less code to rename. It is the only user of several Provider hooks, so those go too.

**Delete outright**
- `worker/providers/youtube/` (590 lines), `worker/testing/fake-youtube.ts`, `worker/scheduler/youtube-delivery.test.ts`, `docs/providers/youtube.md`
- Its entry in `worker/providers/registry.ts`, `YOUTUBE_API` in the test doubles, `youtube: "Yt"` in `web/components/provider-mark.tsx`, and the YouTube lines in both READMEs and `docs/providers/README.md`

**Hooks only YouTube uses, removed from the Provider interface and their callers**
- `estimateCost` (`worker/provider.ts`, `worker/scheduler/run-delivery.ts`): every Post then uses exactly one post of Budget.
- `quota_unit` in `BUDGET_ACTIONS` (`shared/domain.ts`, `shared/provider-limits.ts`); update the Budget row in GLOSSARY.
- the `pacific_midnight` reset (`shared/provider-data.ts`, `worker/budgets/budget-store.ts`)
- `expiryWarningMs` (`worker/provider.ts`, `worker/accounts/token-refresh.ts`): the 7-day default becomes the only warning window.
- Options that point at a file, and `optionMedia` (the custom thumbnail): `worker/provider.ts`, `worker/posts/create-post.ts`, `worker/scheduler/run-delivery.ts`, and the file picker in `web/components/provider-options.tsx`
- Comments that name YouTube (`shared/domain.ts` Shorts duration, `shared/provider-data.ts`, `shared/api.ts`); check whether the video-duration field still has a user.

No data cleanup: this release is a full new deployment (see below), so no YouTube rows exist.

## Proposed vocabulary

| Term | Meaning | Was |
|---|---|---|
| **Connector** | One social network integration (X, Bluesky, LinkedIn Pages…). Code implements the `Connector` interface. | Provider |
| **Connector App** | The user's own developer app for a Connector (client ID and secret). | Provider App |
| **Account** | One connected social account, made by connecting through a Connector. A Connector can have many. *(unchanged)* | Account |

### Why the connected thing stays **Account**

- In Claude, "connector" names the integration; once you connect it, it is just "connected". There is no separate noun. Zapier and Make call it a *connection*, but there one connector has one connection. Here one Connector has many Accounts (two X handles, three LinkedIn Pages), and users call each one an account.
- "Connection" is already on the avoid list for Account in `GLOSSARY.md`, and it would read badly next to Connector ("connect a connection").
- Account touches the DB (`accounts` table, `account_id` everywhere), Budgets, Deliveries and Notifications. Renaming it costs a lot and makes nothing clearer.
- UI copy then reads naturally: "Connectors → X → Connect account".

### What does NOT get renamed

- **Sign-in providers** (`worker/auth/*`, `listSignInProviders`, the sign-in page): these are OAuth identity providers (Google, GitHub). "Provider" is the right standard word there, and it is no longer ambiguous once the rename is done.
- `workers-oauth-provider` (a dependency name).

## Decision: no backward compatibility

This is a breaking release, set up as a **full new deployment** with an empty database. Nothing is carried over: no aliases for old HTTP routes, MCP tool names or fields, and no data migrations.

## Scope (measured on `main` at dffe7e4)

`git grep -i provider`: **~2,290 hits in 172 files** (worker 1,122 · web 171 · .scratch 130 · shared 81 · docs 37 · migrations 15 · READMEs 16). About 40 of those are sign-in providers and stay as they are.

1. **Docs and glossary**: GLOSSARY (Provider row → Connector; add Provider to its avoid list), CODING_STANDARDS, both READMEs, docs/, CLAUDE.md. `.scratch/v1*` are historical specs: leave them.
2. **UI copy** in `web/`.
3. **Code identifiers**: `Provider` interface, `ProviderId`, `ProviderApp`, `worker/provider.ts`, `worker/providers/` → `worker/connectors/`, the Provider contract suite → Connector contract suite, test doubles, `listProviderSummaries`, `ProviderSetupPage`, `ProviderMark`, etc.
4. **Public surface**: `/api/providers/...` → `/api/connectors/...` (≈24 routes); MCP tool `list_providers` → `list_connectors`, and `providerId` → `connectorId` in `worker/mcp/tools.ts` and the API types in `shared/api.ts`.
5. **Database**: the deployment starts empty, so edit the existing migrations in place instead of adding `0010`: `provider_apps` → `connector_apps`, `provider_id` → `connector_id` (in 0003, 0004, 0007), and `text_by_provider` / `options_by_provider` → `*_by_connector` (in 0004), plus their comments. This breaks the CLAUDE.md rule "never edit a released migration" one time on purpose. Record that in the ADR, and add a line to the release notes: "v3 needs a new database; it does not upgrade a v2 deployment."
6. **Stored JSON/KV keys** named `provider…`: rename them freely; there is no old data to read.

## Plan

Step 0 (remove YouTube) as its own commit with `npm run check` green. Then rename in layers 3 → 5 → 4 → 2 → 1, with `npm run check` green after each. Write a short ADR recording the switch to "Connector" and why the connected thing stays "Account".

## Open questions

- ~~`Connector App` vs `Developer App`~~: chose **Connector App** so the rename stays one-to-one. To switch later, rename `ConnectorApp`/`connector_apps` and the UI copy.

## Comments

2026-12-18: done on `investigate/provider-to-connector`: YouTube removed (0d64a5d), then the rename. Migrations 0003/0004/0007 were edited in place for the fresh deployment (ADR 0001). Left as they were: `.scratch/` history, `docs/how-*` history, the `v2.0-providers.png` file name, sign-in providers and `workers-oauth-provider`. `npm run check` passes.
