# Spec: Security hardening: anonymous writes, removed emails and sign-in state

Status: ready-for-agent

Builds on: the merged pull request that closed the open redirect after sign-in and refused to sign without `ENCRYPTION_KEY` (MyNewWish/fanout#27). This spec reuses its return-path check and its missing-key behaviour.

## Problem Statement

I run Fanout on my own Cloudflare account, usually on the Free plan. A security review found that every private endpoint is guarded, but it left these smaller gaps:

- **Strangers can make my instance write.** Starting a sign-in adds a row to D1. Registering an AI client, or opening its approval page, writes to KV. None of these needs a session and none is limited. KV's Free plan allows 1,000 writes a day, so one script could use them up. My own AI clients could then no longer renew their tokens until the next day.
- **Removing an email doesn't finish the job.** Taking an address off the Allowlist blocks that person and their AI clients at once. But the approvals they gave stay in KV, and they vanish from Settings, so I can't see or revoke them. Their unused sessions stay in D1 too. If I add the address back, all of it works again without anyone signing in or approving anything.
- **Upload links outlive access.** An AI client's upload link works for up to an hour, even after its email leaves the Allowlist or I revoke the client.
- **A sign-in isn't tied to the browser that started it.** A callback is accepted from any browser. An allowed person could trick another into being signed in as them, and connecting an Account can be finished by a different person from the one who started it.

## Solution

- Starting a sign-in and opening an AI client's approval page store nothing for strangers. The sign-in is remembered in the browser's own encrypted cookie, and the approval page asks for sign-in first.
- Registering an AI client stays open, because MCP clients need it, but it has a small daily limit per address and per instance. At worst, a flood stops new clients from registering that day. It can't use up the KV writes that approved clients depend on.
- Within 15 minutes of an email leaving the Allowlist, Fanout revokes the AI clients it approved and ends its sessions. Adding the email back starts clean.
- An upload link is refused once its email isn't allowed or its client is revoked.
- A sign-in, or an Account connection, can be finished only by the browser or person that started it.

## User Stories

### Anonymous writes

1. As a self-hoster on the Free plan, I want starting a sign-in to write nothing to the database, so that a stranger can't use up my daily writes.
2. As a self-hoster, I want a sign-in callback with a missing or made-up state to write nothing, so that the callback can't be used for the same attack.
3. As a self-hoster, I want an AI client's approval page to ask for sign-in before anything is stored, so that strangers can't write to KV through it.
4. As an allowed user who isn't signed in, I want to be returned to the AI client's approval after I sign in, so that connecting a client still takes one pass.
5. As an allowed user who is already signed in, I want the approval page to open directly, so that nothing changes for me.
6. As a self-hoster, I want AI client registration limited per address each day, so that one script can't register clients without end.
7. As a self-hoster, I want a daily limit for the whole instance too, so that many addresses together can't use up my KV writes.
8. As a self-hoster, I want registrations over the limit refused without writing anything, so that refusing them costs me no writes.
9. As a user with approved AI clients, I want them to keep renewing their tokens while registration is over its limit, so that an attack doesn't interrupt my work.
10. As a user of an AI client that identifies itself by a metadata document, I want to connect it even when registration is over its limit, so that the limit affects as few clients as possible.
11. As a user connecting an AI client normally, I want limits high enough that I never meet them, so that retrying a setup a few times just works.
12. As a developer of an AI client, I want a refusal in the standard OAuth error format with status 429 and a time to retry, so that my client can explain it.
13. As a self-hoster, I want the limit to log one line a day when it is first reached, so that I can tell why a client couldn't register.
14. As a privacy-minded self-hoster, I want no stranger's IP address stored in readable form, so that the limit doesn't become a visitor log.
15. As a self-hoster, I want old counters deleted automatically, so that the table stays small.
16. As a self-hoster, I want the docs to say what these limits don't cover and which Cloudflare settings do, so that I don't expect protection from a flood of requests.

### Removed emails

17. As the owner, I want the AI clients a removed person approved to be revoked automatically, so that I don't have to remember to do it.
18. As the owner, I want a removed person's sessions ended, so that an old browser can't become signed in again.
19. As the owner, I want adding an email back to require a new sign-in and new approvals, so that returning access is a deliberate step.
20. As the owner, I want access to keep being blocked on the very next request, as today, so that clean-up timing never leaves a gap.
21. As the owner, I want a missing or malformed Allowlist to revoke nothing, so that a typo in the setting doesn't disconnect everyone's AI clients.
22. As an allowed user, I want my own AI clients and sessions untouched when someone else is removed, so that their leaving doesn't affect me.
23. As the owner, I want clients approved before this release to be covered, so that upgrading closes the gap for existing approvals.
24. As the owner, I want clean-up that fails partway to continue on the next run, so that a KV outage doesn't leave approvals behind.
25. As a self-hoster, I want the clean-up to make no KV calls when nobody was removed, so that it doesn't use my daily allowance.
26. As the owner, I want a removed person's Posts and Accounts to stay, so that the shared workspace keeps working.
27. As the owner, I want a removed person's Activity kept for its normal 90 days, so that the record isn't lost with their access.

### Upload links

28. As the owner, I want an upload link refused once its email leaves the Allowlist, so that removal covers links already handed out.
29. As a user, I want an upload link refused once I revoke the client that asked for it, so that revoking takes effect at once.
30. As a user, I want links of my approved clients to work as before, so that agents can still upload Media.
31. As an agent, I want the refusal to use the same message as an expired link, so that I know to ask for a new one and learn nothing about the Allowlist.
32. As the owner, I want a refused upload to store no file and record no Activity entry, so that a dead link leaves no trace.

### Sign-in and connect state

33. As an allowed user, I want a sign-in to finish only in the browser that started it, so that nobody can sign me in as them.
34. As an allowed user, I want a sign-in left for more than 10 minutes to expire as today, so that an old attempt can't be finished later.
35. As an allowed user, I want a finished sign-in's state cleared from my browser, so that pressing Back doesn't repeat it.
36. As an allowed user who started sign-in in two tabs, I want the latest one to work and the older one to say it expired, so that I know to try again.
37. As a user connecting an Account, I want the connection finished only under the email that started it, so that nobody can attach an Account through my browser.
38. As a user whose session ended while connecting an Account, I want to be asked to sign in as today, so that nothing connects without a session.

## Implementation Decisions

### Sign-in state moves to a cookie

- The start route no longer writes a sign-in row to D1. The state token, sign-in provider, PKCE verifier, return path and expiry go into one short-lived cookie, encrypted with a key derived for this purpose alone.
- The crypto module's encrypt and decrypt functions take a purpose, as signing already does. The existing purpose stays the default for saved logins, so nothing already stored becomes unreadable.
- The cookie uses the same attributes as the session cookie (`__Host-` prefix, HttpOnly, Secure, SameSite=Lax) and lasts 10 minutes. SameSite=Lax is required, because the callback is a top-level navigation from another site.
- The callback accepts a sign-in only when the cookie decrypts, hasn't expired, names this sign-in provider, and its state equals the one in the URL. Anything else is the existing `expired` refusal. The cookie is cleared once its own sign-in ends, whether it succeeds, is refused or has expired. A callback for a different sign-in (an older tab, or a made-up one) leaves it alone, so the sign-in in progress still works. After an unexpected server error it stays until it expires; by then the provider's code is used up.
- Browsers drop cookies over 4,096 bytes, so a return path that would make the cookie too long becomes "/".
- **Trade-off:** the server no longer enforces single use itself. Clearing the cookie, the sign-in provider's single-use code and PKCE cover it.
- There is one cookie, so the latest sign-in in a browser wins.

### Connect state records who started it

- Connect states stay in D1: only signed-in users create them. The stored data gains the email that started it, and the callback refuses a different one with the existing "expired" message.
- States saved before the upgrade have no email. They are refused, and the user tries again; they live only 15 minutes.

### Approving an AI client

- The authorize route validates the client's request first, then checks for a session. Without one, it stores nothing and redirects to the sign-in page with the full authorize address as the return path. The consent handle is created only for a signed-in user.
- The sign-in page accepts a return path in its query and passes it to the start route. The Worker's return-path check stays the only judge of what is safe.

### Registration limit

- Limits per UTC day: **10 per address, 100 per instance**. They are named constants, not settings.
- The Worker's entry checks them before the OAuth provider library sees the request. The library's own registration hook isn't used, because it isn't given the Worker's bindings.
- Counters live in a new D1 table, one row per day and key. The key is either the whole instance or an HMAC of the address, made with a key derived for this purpose. IPv6 addresses are grouped by /64, since one person usually controls a whole /64.
- The counters are read first, and a request already over a limit writes nothing. Accepted requests increment both counters atomically. Every registration request that reaches the check counts, valid or not.
- A refusal is an OAuth error with status 429 and `Retry-After` set to the seconds until the next UTC day. It carries the same cross-origin headers the library sends, so browser-based clients can read it.
- A request without Cloudflare's address header counts against the instance limit only.
- If `ENCRYPTION_KEY` is missing, registration is refused: nobody can approve a client in that state anyway.
- Cloudflare's rate-limiting binding was considered and not chosen. It counts over at most 60 seconds, so it can't express a daily limit, and it would change the Wrangler configuration of every existing deployment.
- The existing cron deletes counters older than two days.

### Cleaning up after a removed email

- KV stores approvals under a hash of the email, so Fanout can't list them for an email it no longer knows. A new D1 table records each email that has approved an AI client. Approving a client writes to it before the grant is created, so a failure can't leave an untracked grant.
- The migration fills it from the emails already recorded in AI client usage and in Activity entries for approvals. An approval that was never used and is older than the 90-day Activity retention can't be found this way; the release notes say so.
- The cron compares recorded emails with the Allowlist. For each one no longer allowed, it revokes every grant, deletes the usage rows, and removes the recorded email only on a run that finds no grants left. So a failure is retried, and a grant written back by an approval or token renewal under way is revoked on the next run. Sessions of emails that aren't allowed are deleted in the same step.
- The step is skipped while the configuration checks report any problem with `ALLOWED_EMAILS`.
- With nobody removed, it makes no KV calls. The cron gets the library's helpers for scheduled code, because the per-request helpers don't exist there.
- Emails are compared trimmed and in lower case, as the Allowlist does.
- It logs how many emails were cleaned up, never which. It records no Activity entry, because no person performed the action.
- An email removed and added back between two cron runs keeps its approvals. This is accepted and documented.

### Upload links

- After the signature and expiry pass, the upload route checks that the grant's email is still allowed, and then that its client still has an approval from that email. Forged links therefore never cost a KV call.
- Links that name no client skip the second check. Every refusal uses the existing invalid-or-expired message.

### Data and docs

- Two new numbered migrations, one per ticket: one adds the registration counters, the other adds and fills the approver table. Released migrations aren't edited.
- The configuration and troubleshooting docs cover the registration limit, what happens when an email is removed, and Cloudflare's own protections for floods of requests.

## Testing Decisions

- A good test sends requests to the Worker and checks what a caller, or the stored data, would show. It doesn't call internal functions or assert how they work.
- **One seam: the Worker boundary**, with the existing doubles for D1, KV, R2 and the network. No new seam is needed. The Connector contract suite isn't affected.
- What to test:
  - **Sign-in:** a sign-in works with its cookie and is refused without it, with another browser's, after 10 minutes, or for the other sign-in provider; starting many sign-ins adds no rows. Prior art: the sign-in tests and their shared sign-in helper, which must now carry the cookie.
  - **Connecting an Account:** a second allowed user can't finish the first one's connection. Prior art: the connect callback tests in the endpoint protection suite.
  - **Approval:** without a session, the authorize route writes nothing to KV and leads to sign-in and back; with one, it behaves as today. Prior art: the client authorisation tests in the MCP suite, whose helper must sign in first.
  - **Registration:** the per-address and instance limits, no writes once over, the next day's reset, IPv6 grouping, and token renewal still working while over the limit. Prior art: tests that move a fake clock, such as the session and retry suites.
  - **Removed emails:** after a cron run, grants and sessions are gone and stay gone when the email returns; other people's remain; a malformed Allowlist removes nothing; a failed KV call is finished on the next run. Prior art: the Allowlist test in the MCP suite and the media clean-up tests, which run the cron.
  - **Upload links:** refused after the email is removed and after the client is revoked, with no file stored and no Activity entry. Prior art: the upload link tests in the MCP suite.
  - **Migration:** approvers are filled from existing usage and Activity. Prior art: the migration tests at the Worker boundary.
- Each regression test should be seen to fail on the old code first.

## Out of Scope

- **Permission scopes for AI clients** (for example read-only access). It changes the approval page and every MCP tool, so it needs its own spec.
- **Separate data per allowed email, or roles.** Sharing one workspace is a deliberate v1 decision.
- **Protection from floods of requests.** Requests that Fanout refuses still count towards the Workers daily request limit. Only Cloudflare's own protections can stop them earlier.
- Making the limits configurable, or showing them in the dashboard.
- Notifying anyone when a removed email is cleaned up.

## Further Notes

- The work is split into six tickets in `issues/`. Only 03 (approval after sign-in) is blocked, by 01 (sign-in state). The others can be built in any order; 04 and 05 each add a migration, so the one merged second takes the next number.
- The limits of 10 and 100 are estimates: well above normal use, and about a tenth of KV's daily writes on the Free plan. They can change without a migration.
- "Upload link" and "approval" follow the wording already used in the code and dashboard. No glossary change is needed.
