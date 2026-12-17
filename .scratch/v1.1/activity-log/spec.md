# Spec: Activity log, so each user can see their own history

Status: ready-for-agent

## Problem Statement

I run Fanout for myself and the few people on the Allowlist. When something unexpected happens I can't find out who did it or when. A Post disappears, a Provider App secret changes, an Account is disconnected, or something is published that I didn't write. Fanout keeps no record of who signed in, from where, or what each person or AI client changed.

- The `sessions` table only knows about live sessions, and loses each row at sign-out or expiry.
- `post_events` says what happened to a Post, never who caused it.
- `mcp_client_usage` keeps only the last time each AI client was used.
- Cloudflare's request logs have no email in them and are kept for only a few days.

So I can't answer simple questions about my own use of Fanout:
- Did I really sign in yesterday from that country?
- Did my AI client delete that Post, or did I?
- Has someone been trying to sign in with my email?

## Solution

Fanout keeps an **Activity log**: one entry per action that a signed-in person, or an AI client they approved, takes. Each entry records:
- when it happened;
- who did it (the email);
- how they did it: the dashboard, or a named AI client;
- what they did, and to which Post, Account, Provider App or setting;
- from which IP address and country, with which browser or app;
- whether it worked.

Sign-ins, sign-outs and refused sign-ins for an allowed email are recorded too.

A new **Activity** page in the dashboard shows the signed-in user their **own** history, newest first. Nobody can see another person's entries, even though everyone on the Allowlist shares the same Posts and Accounts. Entries are kept for 90 days, then deleted automatically.

## User Stories

### Seeing my history

1. As a signed-in user, I want an Activity page in the dashboard, so that I can see what I have done in Fanout.
2. As a signed-in user, I want entries listed newest first, so that the most recent actions are at the top.
3. As a signed-in user, I want to load older entries page by page, so that a long history stays fast to open.
4. As a signed-in user, I want each entry to show the time in my own time zone, so that I can match it to what I remember.
5. As a signed-in user, I want each entry to say in plain words what was done (for example "Scheduled a Post for 3 accounts"), so that I don't have to decode action names.
6. As a signed-in user, I want each entry to say whether it came from the dashboard or an AI client, and which one, so that I can tell my own clicks from an agent's actions.
7. As a signed-in user, I want each entry to show the IP address and country it came from, so that I can spot access from somewhere I've never been.
8. As a signed-in user, I want each entry to show a short browser or app description, so that I can tell my laptop from my phone.
9. As a signed-in user, I want to open the Post, Account or Provider an entry is about when it still exists, so that I can check its current state.
10. As a signed-in user, I want an entry to keep the name of the Account or Provider it was about even after that thing is deleted, so that "Removed Account @shop on X" still makes sense later.
11. As a signed-in user, I want to see only my own entries, so that the other people on the Allowlist keep their privacy and I keep mine.
12. As a signed-in user, I want an empty Activity page to say that nothing has been recorded yet and how long entries are kept, so that I'm not confused on a new instance.

### Sign-in and sessions

13. As a signed-in user, I want each successful sign-in recorded with the sign-in provider (GitHub or Google), so that I know how each session started.
14. As a signed-in user, I want each sign-out recorded, so that I can see when a session was ended on purpose.
15. As a user on the Allowlist, I want a refused sign-in recorded in my history when it named my email (for example the email wasn't verified with the sign-in provider), so that I learn that someone tried to sign in as me.
16. As a signed-in user, I want refused sign-ins to stand out in the list, so that I notice them.
17. As the owner, I want sign-in attempts by emails that aren't on the Allowlist left out of everyone's Activity, so that strangers can't fill the database or appear in someone's history.

### Posts

18. As a signed-in user, I want creating a Post recorded, with whether it was a draft, scheduled for a time, or published now, so that I can see what I set in motion.
19. As a signed-in user, I want editing a Post recorded, including a change of its scheduled time, so that I can see who changed a schedule.
20. As a signed-in user, I want deleting a Post recorded, so that I can find out when a Post vanished.
21. As a signed-in user, I want each manual Retry of a Delivery recorded, so that I can see who forced another Attempt.
22. As a signed-in user, I want duplicating a Post recorded, so that the new Post's origin is clear.
23. As a signed-in user, I want each Post entry to name the Accounts it was for, so that I know where it went.

### Accounts, Provider Apps and settings

24. As a signed-in user, I want connecting an Account recorded with its Provider and label, so that I know who added it.
25. As a signed-in user, I want renaming an Account recorded, so that a label change can be traced.
26. As a signed-in user, I want removing an Account recorded, so that a disconnection can be traced.
27. As a signed-in user, I want saving or removing a Provider App recorded, so that I know who changed developer app values or secrets.
28. As a signed-in user, I want Provider App entries never to contain the saved values, so that the log can't leak a secret.
29. As a signed-in user, I want changes to Settings recorded with which setting changed, so that a changed default can be traced.
30. As a signed-in user, I want each Media upload recorded with its file type and size, so that I can see what was uploaded and through which client.

### AI clients (MCP)

31. As a signed-in user, I want approving an AI client recorded with its name, so that I know when each client got access.
32. As a signed-in user, I want denying an AI client recorded, so that I see attempts to connect clients I didn't want.
33. As a signed-in user, I want revoking an AI client recorded, so that I know when access ended.
34. As a signed-in user, I want every MCP tool call that changes something recorded under my email with the client's name, so that an agent's actions appear in my history next to mine.
35. As a signed-in user, I want read-only MCP tool calls left out, so that agents listing Accounts or Posts don't bury the real changes.
36. As a signed-in user, I want a failed MCP change recorded with its reason, so that I can see what an agent tried and couldn't do.

### Retention and limits

37. As the owner, I want entries older than 90 days deleted automatically, so that the database stays small on the Free plan.
38. As the owner, I want recording to cost at most one database row per action, so that the D1 Free plan's daily write limit is never in danger.
39. As the owner, I want an action to still succeed if its Activity entry couldn't be written, with the failure logged, so that the Activity log never blocks posting.
40. As the owner, I want removing an email from the Allowlist to stop that person seeing anything, including their own Activity, so that access ends completely.

### Developers

41. As a developer adding a new route or MCP tool that changes data, I want one obvious way to record Activity, so that coverage stays complete.
42. As a developer, I want a test that fails when a state-changing dashboard route or MCP tool records nothing, so that a new route can't silently skip the log.

## Implementation Decisions

### Vocabulary

- **Activity** is the user-facing name for the history. One record is an **Activity entry**. The code uses these words too, not "audit". Both terms should be added to the glossary.
- An entry's **actor** is the email plus how the action arrived: `dashboard` (a session) or `mcp` (an approved AI client, with its OAuth client ID and name).

### Data model (new migration)

- A new numbered migration adds one `activity` table:
  - `id`: increasing integer, the primary key;
  - `at`: time in ms;
  - `email`: the actor, lowercased;
  - `via`: `dashboard` or `mcp`;
  - `client_id` and `client_name`: set only when `via = mcp`;
  - `action`: from a fixed list (below);
  - `target_kind`: `post`, `account`, `provider_app`, `settings`, `media`, `mcp_client` or none;
  - `target_id`;
  - `target_label`: a snapshot of the name at the time, for Accounts, Providers and AI clients;
  - `detail`: small JSON for action-specific facts, such as the Post mode and scheduled time, the Account IDs, which settings changed, and Media type and size;
  - `ip`, `country`, `user_agent` (cut to 200 characters);
  - `outcome`: `ok` or `failed`;
  - `failure`: a short reason when it failed.
- One index on `(email, id)` serves the paged, per-user query.
- The migration follows the Worker's splitting rules: one statement per line ending in `;`, whole-line comments, no triggers.
- Post text, Provider App values, tokens and file contents are **never** stored. A Post is referred to by ID only.

### Actions recorded

- **Sign-in:** `sign_in`, `sign_in_refused` (only when a returned email is on the Allowlist, for example not verified), `sign_out`.
- **Posts:** `post_create` (detail: draft, scheduled with time, or publish now, plus Account IDs), `post_update`, `post_delete`, `post_retry` (Delivery ID), `post_duplicate` (new Post ID).
- **Accounts:** `account_connect` (one entry per connected Account), `account_update`, `account_remove`.
- **Provider Apps:** `provider_app_save`, `provider_app_remove`.
- **Settings:** `settings_update` (names of the changed settings only).
- **Media:** `media_upload`, through the dashboard or an MCP upload link. Thumbnails aren't recorded.
- **AI clients:** `mcp_client_approve`, `mcp_client_deny`, `mcp_client_revoke`.
- **Not recorded:**
  - reads;
  - marking Notifications read;
  - budget checks;
  - starting an OAuth connect (only its completion counts, as `account_connect`);
  - requests refused by validation before anything changed. MCP tool failures are the exception: they're recorded as `failed` (user story 36).

### Recording

- A single Activity module offers two functions:
  - **record**: takes the actor, action, target, detail and outcome;
  - **list**: takes an email and a cursor.

  Nothing else writes to the table.
- **Building the actor:**
  - For dashboard requests, middleware on the signed-in router builds the actor once per request from the session email, `CF-Connecting-IP`, the request's Cloudflare country and `User-Agent`.
  - For MCP calls, the MCP handler builds it from the grant's email and the OAuth client ID. The client name comes from the grant metadata (`clientName`).
  - The sign-in callback and sign-out build it from the email just verified, or the session being ended.
- **Where entries are written:** each state-changing handler records its entry after its change succeeds. The MCP tool runner records once per state-changing tool, using the tool's existing read-only annotation to decide which tools count.
- **Writing is best-effort.** A failed insert is logged with `console.error` and never changes the response.
- The MCP upload-link route has no session. Its entry is attributed to the actor that requested the upload, so the upload grant carries that email and client ID. Its signature must cover them.

### API

- `GET /api/activity?cursor=…` is signed in like every other `/api` route. It returns up to 50 entries, newest first, plus a next cursor.
- The server always filters by the session's email. The endpoint takes no email parameter.
- Response types live with the other shared API types.
- There is no MCP tool for reading Activity in this version.

### Retention

- The existing 15-minute cron pass deletes entries older than 90 days, next to its session and state cleanup.
- The 90 days is one named constant.

### Dashboard

- A new **Activity** item in the navigation opens a page listing the signed-in user's entries. Each row shows:
  - the time, in the user's zone;
  - a plain sentence describing the action;
  - "Dashboard" or the AI client's name;
  - IP and country;
  - a shortened user agent;
  - a link to the target when it still exists.
- `failed` and `sign_in_refused` entries are visibly marked.
- A "Load older" button follows the cursor.
- The page follows the existing design language and components.

### Security and privacy

- Entries are visible only to their own email. The other people on the Allowlist, who share the instance's data, can't read them.
- Removing an email from the Allowlist already ends its sessions and AI clients, and therefore its access to its Activity.
- IP addresses are personal data that the user sees only about themselves. They're kept no longer than the retention period.

## Testing Decisions

- Good tests act as a user or AI client through the Worker and read the result back the way a user would, through `GET /api/activity`. They assert on what the user sees: which entries, in which order, with which actor, target and outcome. They never look at table rows or private helpers.
- **One seam: the Worker boundary**, with the existing doubles: in-memory D1, R2, KV and Durable Objects, a faked outbound fetch, and the sign-in helper. No new seam is added.
- Cases to cover:
  - Sign-in through GitHub and Google records `sign_in`. A not-verified allowed email records `sign_in_refused` in that user's history. An email not on the Allowlist records nothing anywhere.
  - Sign-out records `sign_out`.
  - Every state-changing dashboard route records exactly one entry, with the right action and target, and Provider App entries contain no saved values. A table-driven test walks the full list of state-changing routes, so a new route without an entry fails it.
  - MCP:
    - each state-changing tool records an entry with `via = mcp` and the client's name;
    - read-only tools record nothing;
    - a failed tool call records `failed` with its reason;
    - an MCP upload through the upload link is attributed to the client that asked for it.
  - Approving, denying and revoking an AI client are recorded.
  - Two allowed users each see only their own entries. Paging returns every entry exactly once, newest first.
  - Removing a user's email from the Allowlist makes `GET /api/activity` refuse them.
  - The cron deletes entries older than 90 days and keeps newer ones.
  - If the Activity insert fails, the action still succeeds.
  - The new migration applies from an empty database and on top of v0.1.0's schema, as the migration tests already do.
- **Prior art:**
  - the sign-in and allowlist tests that call the Worker with the GitHub and Google fakes;
  - the MCP tests that drive the OAuth flow and tool calls through the Worker;
  - the Notification tests that page through a list endpoint;
  - the cron-driven Media cleanup tests.
- The Activity page is checked by hand against the existing dashboard pages, like the rest of the web app.

## Out of Scope

- Seeing other people's Activity, or an owner-wide or admin view of everyone's history.
- Recording what the scheduler does on its own: publishing, automatic retries, token renewal. `post_events` and Notifications already cover that.
- Recording reads, page views or API calls that changed nothing.
- Alerts such as "new sign-in from a new country", or emails about Activity.
- Listing or ending other live sessions ("sign out everywhere").
- Exporting Activity (CSV or JSON), searching it or filtering it.
- An MCP tool for reading Activity.
- Recording sign-in attempts by emails that aren't on the Allowlist.
- Changing the retention period from the dashboard.
- Making entries tamper-proof (hash chains or an external sink). Anyone with access to the Cloudflare account can still change D1.

## Further Notes

- This came out of a security review of v0.1.0, which found the gaps listed in the Problem Statement.
- **Glossary:** add **Activity** and **Activity entry**, and avoid "audit log" and "history" as identifiers.
- **Write budget:** one row per action, against D1 Free's 100,000 rows written per day. Even an agent making hundreds of changes a day is far below the limit. The cron deletion runs once per pass, as one statement.
- **Upload grant:** the MCP upload grant gains the actor's email and client ID, and its signature covers them. Upload URLs issued before the deploy will fail their signature check and must be requested again. They last an hour, so this is acceptable.
- The obvious follow-ups are an "every user's Activity" view for an owner role, and alerts on new sign-in locations. Both are out of scope here.
