# Spec: Rewrite as a provider-based, self-hosted social scheduler on Cloudflare Free

Status: ready-for-agent

## Problem Statement

I run a self-hosted social media scheduler on my own Cloudflare account. My current scheduler works, but it is shaped around a fixed list of "platforms", it follows another product's public API and CLI conventions, and it protects everything with one shared admin password. That leaves me with several problems:

- Adding a new network (YouTube in particular) means touching the scheduler, the routes, the dashboard and the types, instead of writing one self-contained module.
- There is no guided way to create the developer apps each network needs. I have to read external docs, find the right products and scopes, and know where to paste a callback URL.
- Signing in with a shared password is weak: guessing is only loosely rate-limited, sessions can't be revoked, and there is no way to say "only these email addresses may use this".
- AI agents reach the scheduler through a separate npm MCP package and long-lived API keys, rather than a standard remote MCP server with OAuth.
- Uploaded media is never deleted, so the free R2 allowance slowly fills up with files that have already been published.
- When a delivery fails for good, nobody tells me; I only find out by opening the dashboard.
- Rate limits are handled by reacting to errors, not by staying inside each network's documented limits, which risks blocked apps and wasted (sometimes paid) API calls.
- The database schema upgrades itself with ad-hoc statements, with no versioned migration history.

## Solution

A new project (working name **fanout**, in a new private repo under MyNewWish, AGPL-3.0) that keeps the proven publishing behaviour of my earlier scheduler but is rebuilt around a single **Provider** interface:

- Every social network is a **Provider**: one module that declares its setup guide, credentials, post options, limits and publishing steps. Adding a network means implementing that interface and nothing else. All seven current networks (Bluesky, X, LinkedIn, Threads, Instagram, Facebook Pages, TikTok) are ported, and **YouTube** is added.
- Each Provider has **one developer app** (its **Provider App**) and **any number of connected Accounts**, each with a user-chosen label.
- The dashboard includes a **step-by-step setup wizard** for every Provider App, generated from the provider's own guide data, with the exact callback URL to copy.
- People sign in with **GitHub or Google**; only email addresses in a deploy-time allowlist get in. The same identity protects a **remote MCP server** built into the Worker, which AI clients add by URL and authorise once in the browser.
- The scheduler stays inside each network's limits using **per-account budgets**: it postpones a delivery rather than calling a network that would reject it, honours `Retry-After`, and avoids unnecessary calls.
- Failed deliveries are retried automatically three times, then reported. A **Retry** button makes exactly one more attempt per click. Reports always appear in the dashboard and, optionally, by **email through Cloudflare Email Service** when the owner has a domain on Cloudflare.
- Media is **deleted as soon as every delivery of a post has published**. The post keeps the networks' post URLs and a small thumbnail made in the browser at upload time.
- Everything fits the **Cloudflare Workers Free plan** and can be deployed with one click (once the repo is public) or with a guided terminal setup.
- The database is managed with **versioned migrations** from the first release.

Work is delivered in phases, each approved before the next starts: (1) this spec, (2) interfaces reviewed as TypeScript, (3) UX designs made with Claude Design, (4) implementation, starting with the interfaces.

## User Stories

### Deploying and first run

1. As a self-hoster, I want to deploy the app to my Cloudflare account with one click, so that I don't need a terminal.
2. As a self-hoster, I want the deploy to create the database, media bucket, key-value store and Durable Objects for me, so that I don't provision anything by hand.
3. As a self-hoster, I want the deploy to ask me for the allowed sign-in emails and an encryption key, so that the app is locked to me from the first request.
4. As a self-hoster, I want everything to run within the Workers Free plan, so that hosting costs me nothing.
5. As a self-hoster without the deploy button (private repo), I want a guided terminal setup that logs in, deploys and sets secrets, so that I can deploy before the repo is public.
6. As a self-hoster, I want re-running setup to never replace my existing encryption key, so that I can't accidentally make my stored tokens unreadable.
7. As a self-hoster opening a fresh deployment, I want a public setup page that shows the exact sign-in callback URLs and step-by-step instructions for creating a GitHub or Google sign-in app, so that I can finish setup without reading external docs.
8. As a self-hoster, I want that setup page to have no input fields, so that nobody who finds my URL first can configure my instance.
9. As a self-hoster, I want the setup page to disappear once a sign-in provider is configured, so that the public surface stays minimal.
10. As a self-hoster, I want the database schema to upgrade itself after each deploy through versioned migrations, so that updates are safe and repeatable.
11. As a self-hoster, I want a migration to run only once even if several requests arrive together after a deploy, so that the schema is never corrupted.
12. As a self-hoster updating from an older version, I want every migration since my version applied in order, so that skipping releases is safe.

### Signing in and access

13. As an allowed user, I want to sign in with GitHub, so that I don't manage another password.
14. As an allowed user, I want to sign in with Google as an alternative, so that I can use whichever account I have.
15. As the owner, I want only email addresses in the allowlist to get in, so that a stranger with a GitHub or Google account can't use my instance.
16. As the owner, I want the allowlist set at deploy time as a secret, and never stored in the repo or database, so that it can't be changed through the app.
17. As the owner, I want to change the allowlist in the Cloudflare dashboard, so that I can add or remove people without redeploying code.
18. As an allowed user, I want only verified emails from GitHub or Google to count, so that an unverified address can't be used to get in.
19. As an allowed user, I want to stay signed in for a reasonable period, so that I'm not asked to sign in constantly.
20. As an allowed user, I want to sign out, and have that session actually stop working, so that a stolen session can be revoked.
21. As the owner, I want removing an email from the allowlist to lock that person out on their next request, so that access can be withdrawn quickly.
22. As the owner, I want everyone on the allowlist to share one workspace, so that a small trusted team can work together without roles.

### Providers and Provider Apps

23. As a user, I want a Providers page showing every supported network and whether its app is set up, so that I can see what's left to configure.
24. As a user, I want a setup wizard for each Provider App that tells me which developer portal to open, which products and scopes to enable, and where to paste the callback URL, so that I can create the app correctly the first time.
25. As a user, I want the callback URL shown with a copy button, so that I don't mistype it.
26. As a user, I want each wizard to tell me the network's test-mode limits (for example TikTok's private-only posts, Threads' tester requirement, YouTube's Testing-mode token expiry), so that I'm not surprised later.
27. As a user, I want to enter the app's ID and secret in the wizard and have them stored encrypted, so that my credentials are safe at rest.
28. As a user, I want the secret never shown again after saving, so that it can't be read from the dashboard.
29. As a user, I want to replace or remove a Provider App's credentials, so that I can rotate them.
30. As a user, I want Bluesky to need no developer app (just a handle and app password), so that it's the quickest to connect.

### Accounts

31. As a user, I want to connect several accounts on the same Provider (for example two X accounts or several Facebook Pages), so that I can manage all of them from one place.
32. As a user, I want to give each Account a label, so that I can tell similar accounts apart.
33. As a user, I want to see each Account's status (active, needs reconnect, token expiring in N days), so that I can fix problems before a post fails.
34. As a user, I want to reconnect an Account and have it keep its identity and scheduled posts, so that reconnecting doesn't break anything.
35. As a user, I want to disconnect an Account and have its pending deliveries cancelled, so that nothing posts to an account I removed.
36. As a user, I want tokens refreshed automatically and in the background, so that accounts don't expire just because I didn't post for a while.
37. As a user, I want a warning seven days before a token expires that can't refresh itself (LinkedIn, YouTube in Testing mode), so that I can reconnect in time.
38. As a user, I want to see each Account's remaining rate-limit budget, so that I know how many more posts it can take today.

### Composing and scheduling

39. As a user, I want to write one post and choose any combination of Accounts across Providers, so that I can publish everywhere at once.
40. As a user, I want per-Provider character counts and limits shown while I type, so that I know the post will be accepted everywhere.
41. As a user, I want to override the text per Provider when needed, so that I can tailor a post to each network.
42. As a user, I want Provider-specific options (YouTube title, description, privacy, Shorts, thumbnail; TikTok privacy and interaction settings; Facebook link; Instagram cover) shown only for the Providers I picked, so that the composer stays simple.
43. As a TikTok user, I want the composer to follow TikTok's posting rules (creator info shown, no default privacy, interaction toggles off by default, music-usage consent), so that my app stays compliant.
44. As a user, I want to upload images and videos up to 100 MB, so that I can post media.
45. As a user, I want only safe media types accepted (JPEG, PNG, GIF, WebP, MP4, MOV, WebM), so that uploads can't be used to serve active content from my domain.
46. As a user, I want a small thumbnail made in my browser when I upload, so that the post still has a preview after the media is deleted.
47. As a user, I want to save a draft, so that I can finish a post later.
48. As a user, I want to schedule a post for a time in my time zone, so that it goes out when my audience is online.
49. As a user, I want to publish immediately, so that I can post right away.
50. As a user, I want to edit or reschedule a scheduled post until it starts publishing, so that I can change my mind.
51. As a user, I want to delete a draft or scheduled post and have its deliveries cancelled, so that it never posts.
52. As a user, I want validation errors before saving (too many images, video not allowed, missing YouTube title, text too long), so that I don't schedule a post that will fail.
53. As a user, I want to be warned when a post would exceed an Account's rate-limit budget at the chosen time, so that I can pick another time.

### Posts and deliveries

54. As a user, I want a list of posts filtered by status (draft, scheduled, publishing, published, partial, failed), so that I can find what I need.
55. As a user, I want a post detail page showing each Delivery's status, error and link to the live post, so that I can check every network at a glance.
56. As a user, I want a timeline of events for each post (scheduled, published, retried, failed, postponed), so that I can see what happened and why.
57. As a user, I want a Delivery postponed by a rate-limit budget to show when it will run and why, so that a delay isn't a mystery.
58. As a user, I want a post published to the same network twice never to happen, even if the system crashes mid-publish, so that I'm never embarrassed by duplicates.
59. As a user, I want large videos uploaded in chunks across several steps, so that 100 MB files work within the free plan's limits.
60. As a user, I want videos that a network is still processing to be checked with increasing gaps until they go live, so that they publish without wasting calls.
61. As a user, I want to post again or duplicate a published post, so that I can reuse good content.
62. As a user, I want "post again" to offer text-only or to ask me to re-attach media when the original media has been deleted, so that it's clear what will be posted.

### Retries and notifications

63. As a user, I want a failed Delivery retried automatically three times with growing gaps, so that temporary network problems fix themselves.
64. As a user, I want errors that can't fix themselves (expired login, rejected content) to skip automatic retries, so that time and API calls aren't wasted.
65. As a user, I want a Retry button on each failed Delivery that makes exactly one attempt per click, so that I control manual retries.
66. As a user, I want a "Retry all failed" button on a post, so that I can retry everything in one action.
67. As a user, I want the Retry button disabled while an attempt runs, so that double-clicking can't post twice.
68. As a user, I want the Retry button disabled with an explanation when the Account needs reconnecting or the media was deleted, so that I know what to fix first.
69. As a user, I want a notification in the dashboard when a Delivery fails for good or an Account needs reconnecting, so that I find out without checking every post.
70. As a user with a domain on Cloudflare, I want those notifications also sent by email through Cloudflare's free Email Service, so that I hear about failures when I'm away.
71. As a user without a domain, I want email to be simply off, with no errors, so that the app still works fully on workers.dev.
72. As a user, I want failures within a 10-minute window combined into one email, so that a bad hour doesn't flood my inbox.
73. As a user, I want each email to include the post text, the Account, the error in plain words, a suggested fix and a link to the post, so that I can act immediately.
74. As a user, I want a Settings card that shows whether email is configured, guides me through setting it up, and sends a test email, so that I can confirm it works.
75. As the owner, I want notification recipients set by a deploy-time secret, falling back to the sign-in allowlist, so that recipients can't be changed through the app.

### Media lifecycle

76. As a user, I want a post's media deleted as soon as every Delivery has published, so that storage stays inside the free 10 GB.
77. As a user, I want media of a post with failed Deliveries kept until a retry succeeds, the post is deleted, or 30 days pass, so that I can still retry.
78. As a user, I want uploads never attached to a post deleted after 24 hours, so that abandoned uploads don't use space.
79. As a user, I want a post whose media was deleted to clearly say so, so that I understand why re-publishing with media isn't possible.
80. As a user, I want drafts and scheduled posts to keep their media, so that they publish correctly.
81. As a network fetching my media by URL (Instagram, Threads, Facebook), I need a signed, expiring link, so that only intended fetchers can read the file.

### Rate limits and platform rules

82. As a user, I want each Provider's documented posting limits enforced per Account before calling the network, so that my apps aren't throttled or blocked.
83. As a user, I want limits the network reports dynamically (Instagram's and Threads' publishing limits) read from the network rather than hard-coded, so that they stay accurate.
84. As a user, I want the scheduler to honour `Retry-After` and usage headers when a network says to slow down, so that I stay a good API citizen.
85. As a Bluesky user, I want login sessions reused, so that the 300-per-day session limit is never hit.
86. As an X user paying per post, I want no unnecessary X calls, so that I don't waste credits.
87. As a YouTube user, I want uploads kept within the daily upload quota, so that uploads don't start failing mid-day.

### YouTube

88. As a user, I want to connect one or more YouTube channels, so that I can upload videos to them.
89. As a user, I want to set a title, description, tags, privacy (public, unlisted, private), "made for kids" and a custom thumbnail, so that the video is published the way I want.
90. As a user, I want vertical or square videos up to three minutes to become Shorts automatically, with the composer explaining this rule, so that I know how Shorts are created.
91. As a user, I want large videos uploaded with YouTube's resumable protocol in chunks across steps, resuming from where it stopped after an interruption, so that uploads are reliable.
92. As a user, I want the YouTube setup guide to explain Testing vs In production, the 7-day token expiry in Testing, and the unverified-app warning screen, so that I can choose knowingly.

### MCP and AI agents

93. As an AI client user, I want to add the scheduler to Claude, Cursor or another MCP client by URL, so that I don't install a package.
94. As an AI client user, I want to authorise the client once in my browser with the same GitHub or Google sign-in, so that the agent acts only with my permission.
95. As the owner, I want MCP clients that aren't signed in by an allowed email to be refused, so that the MCP server is as protected as the dashboard.
96. As the owner, I want to see connected MCP clients in Settings and revoke any of them, so that I can cut off an agent.
97. As an agent, I want tools to list Providers, list Accounts and check remaining limits, so that I can plan posts.
98. As an agent, I want tools to create, update, get, list and delete posts, and to schedule or publish them, so that I can manage content end to end.
99. As an agent, I want a tool that returns a signed upload URL for media, so that I can attach files larger than an MCP message.
100. As an agent, I want a retry tool that behaves exactly like the Retry button, so that I can recover failures.
101. As an agent, I want each tool's input schema to include each Provider's options, so that I can fill YouTube or TikTok fields correctly.
102. As an agent, I want tools that need a browser (connecting accounts, setting up Provider Apps) to return a dashboard link instead, so that I can hand off to the user.
103. As an agent, I want an idempotency key on post creation, so that a retried call never posts twice.

### Extending

104. As a contributor, I want to add a new network by writing one module that implements the Provider interface, its options schema and its setup guide, so that nothing else needs changing.
105. As a contributor, I want a shared test suite that every Provider must pass, so that a new Provider behaves like the others.
106. As a contributor, I want the setup guide documentation generated from each Provider's guide data, so that docs and wizard never disagree.

### Security

107. As the owner, I want all tokens and Provider App secrets encrypted at rest, so that a database leak doesn't expose them.
108. As the owner, I want security headers (Content-Security-Policy, HSTS, nosniff, referrer policy) on every response, so that injected scripts and downgrade attacks are blocked.
109. As the owner, I want the instance URL used in media links set only from signed-in requests, so that strangers can't change it.
110. As the owner, I want state-changing requests accepted only from my own origin, so that other sites can't act as me.

## Implementation Decisions

### Project and stack

- New private repository under the MyNewWish organisation, working name **fanout** (name not yet confirmed). License AGPL-3.0. Proven logic from the earlier scheduler is ported where it fits.
- Repository stays private during development; it becomes public at the v1 release so the Deploy to Cloudflare button works. Until then, deployment is via the guided terminal setup.
- Backend: TypeScript on Cloudflare Workers with Hono. Frontend: React, Vite, Tailwind v4 and React Router, built to static assets served by the Worker.
- Bindings: D1 (data), R2 (media), KV (OAuth server storage only), Durable Objects (one per Delivery, plus one per Account for serialised token refresh), static assets, one cron trigger. An email binding is optional and not in the default configuration.
- Vocabulary: **Provider** (a network integration), **Provider App** (the user's developer app for a Provider), **Account** (a connected social account), **Post**, **Delivery** (one Post to one Account), **Step** (one unit of publishing work), **Budget** (per-Account rate-limit allowance), **Notification**.

### Configuration (deploy-time secrets and variables)

- `ALLOWED_EMAILS`: comma-separated sign-in allowlist. Never stored in the database or repo.
- `ENCRYPTION_KEY`: encrypts tokens and Provider App secrets; derives signing keys. Never replaced by setup.
- `AUTH_GITHUB_ID` / `AUTH_GITHUB_SECRET` and/or `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET`: sign-in apps, set as secrets after the first deploy using the public setup page's instructions.
- `NOTIFY_EMAILS` (optional, falls back to `ALLOWED_EMAILS`) and `EMAIL_FROM` (optional) plus the optional `EMAIL` binding.
- Deploy button prompts come from the example env file, with descriptions in the package manifest.

### Provider interface

- A Provider module declares: identity (id, display name, icon), its **setup guide** as data (portal links, products/scopes, callback URL placement, fields with help text, test-mode limits), its **Provider App fields**, its **connect method** (OAuth with PKCE, or credentials), an optional **token refresh** with a refresh-ahead window, its **content limits** (characters, images, video allowed, text-only allowed, accepted media types and sizes), its **rate limits** as data (static per-period caps and/or a function to read the network's own remaining allowance), its **post options schema**, and a **publish step** function.
- The publish step receives the post content, resolved media handles, the Account, a token-save callback and the previous step's saved state, and returns one of: **done** (platform post ID and URL), **wait** (saved state and delay), or **error** (message, retryable, needs-reconnect, optional retry-after).
- The scheduler, not the Provider, owns retries, budgets, token refresh, step journaling, never-post-twice guarantees and notifications.
- Each Provider's post options are a single Zod schema used for server validation, to generate composer form fields, and as part of the MCP tool input schema.
- A Provider registry is the only place that lists Providers.

### Data model (initial migration)

- Accounts: Provider, platform user ID (unique per Provider), label, display data, encrypted tokens, token expiry, refresh-token expiry where known, status (active, reconnect), metadata.
- Provider Apps: Provider, encrypted credentials, updated time.
- Posts: text, per-Provider text overrides, per-Provider options, status, scheduled time, timestamps, media-deleted flag.
- Deliveries: Post, Account, status (pending, running, postponed, published, failed), attempts, automatic-retry count, run time, saved step state, platform post ID and URL, error, retry-after.
- Media: R2 key, filename, type, size, thumbnail, attached Post, created and deleted times.
- Events: per Post and Delivery timeline entries.
- Budget usage: per Account and period, counts of publishes.
- Notifications: type, Post/Account reference, message, read state, emailed state, batch window.
- Idempotency keys, OAuth sign-in state, settings (time zone, instance URL), and a schema migrations table.

### Migrations

- Versioned SQL migration files in wrangler-compatible format are bundled into the Worker and applied in order on the first request after a deploy, recorded in a migrations table, guarded by a lock so concurrent requests can't apply the same migration twice. The same files can also be applied with wrangler by hand.

### Authentication

- Dashboard sign-in: the Worker runs GitHub and Google OAuth itself; a user is admitted only if the provider returns a verified email that is in `ALLOWED_EMAILS` (case-insensitive). Sessions are stored server-side so sign-out and allowlist removal take effect immediately; the allowlist is re-checked on every request.
- Until at least one sign-in provider is configured, the only page served is a public setup guide with no inputs.
- MCP authorization: the Worker is an OAuth 2.1 authorization server and protected resource using Cloudflare's workers-oauth-provider library (KV-backed). It publishes protected-resource and authorization-server metadata, requires PKCE S256, supports Client ID Metadata Documents and (for older clients) dynamic client registration, validates token audience, and rotates refresh tokens for public clients. The authorise step reuses the dashboard sign-in and allowlist.
- KV writes are kept well under the free 1,000 per day: only OAuth grant and token operations write to KV; all other state lives in D1.

### API surfaces

- An internal JSON API serves the dashboard. Its request and response types are shared with the frontend and with the MCP tools; there is no public REST API and no API keys.
- Remote MCP server over Streamable HTTP using the stateless MCP handler (not the deprecated stateful agent class). Tools: list providers, list accounts, get limits, create media upload, create post (draft, scheduled or immediate, with idempotency key), update post, get post, list posts, delete post, retry delivery. Account connection and Provider App setup return dashboard links.
- Media upload for MCP uses a signed, single-use, one-hour upload URL; dashboard uploads stream directly with the session.

### Scheduling, retries and budgets

- Each Delivery is a Durable Object whose alarm is its schedule; each alarm runs one Step. Step outcomes are journaled in Durable Object storage before being written to D1, so a platform call that succeeded is never repeated.
- Before a Step that publishes, the scheduler checks the Account's Budget. If publishing would exceed it, the Delivery becomes **postponed** until the next allowed time, with an event explaining why; postponement does not count as an attempt.
- Automatic retries: after the first attempt, up to **three** automatic retries at about 1, 5 and 20 minutes (longer if the network's `Retry-After` says so). Non-retryable errors and needs-reconnect errors fail immediately. After the last retry, the Delivery is failed and a Notification is raised.
- Manual retry: one attempt per click, no automatic retries afterwards, no email for its failure, refused while running, refused if the Account needs reconnecting or media is deleted. The MCP retry tool uses the same path.
- Cron (every 15 minutes): re-arms Deliveries whose alarm went missing; refreshes tokens that are inside their refresh-ahead window even if no post is due; raises expiry warnings 7 days ahead for tokens that can't refresh; deletes expired media; sends batched notification emails.
- Fewer calls: Bluesky sessions reused; tokens refreshed only when due; video processing polled with backoff; profiles not refetched after connecting; per-network dynamic limits read at most once per Budget period and cached in D1.

### Media lifecycle

- Accepted types: JPEG, PNG, GIF, WebP, MP4, MOV, WebM; 100 MB per file. Served only via signed, expiring URLs with nosniff.
- The browser generates a small WebP thumbnail at upload: a shrunk copy of an image, or the first frame of a video. It is kept for the life of the Post.
- Media uploaded through MCP has no browser at upload time, so it starts without a thumbnail. The next time the dashboard shows that Post while its media still exists, the browser makes the thumbnail the same way and saves it with `PUT /api/media/:mediaId/thumbnail`. If the media is deleted before that, the Post shows a plain tile for its media type (image or video). No thumbnails are made in the Worker.
- Media is deleted from R2 when every Delivery of its Post has published; when some failed, after a successful retry, deletion of the Post, or 30 days; unattached uploads after 24 hours. Deliveries keep the networks' post IDs and URLs as the record.

### Notifications and email

- Notifications are always stored and shown in the dashboard.
- Email is optional and uses only Cloudflare Email Service via the `send_email` binding on the Free plan, which requires a domain onboarded to Cloudflare and verified recipient addresses. Without the binding and `EMAIL_FROM`, email is disabled with no errors. No third-party email providers.
- Triggers: final Delivery failure, Account needs reconnecting, token expiring within 7 days without self-refresh. Failures within 10 minutes are batched into one email. A Notifier interface isolates the sending mechanism.

### YouTube Provider

- OAuth with offline access and the upload scope; channels listed after connect, each becoming an Account.
- Upload via the resumable protocol: chunks are multiples of 256 KB, sent across Steps, with progress checked and resumed after interruptions; an expired session restarts the upload.
- Options: title (required), description, tags, privacy, made-for-kids, custom thumbnail (optional, separate quota cost), category.
- Shorts are determined by YouTube (vertical or square, up to three minutes); the composer explains this.
- Budget: daily upload cap per project and the shared daily quota for other calls.

### Security

- Content-Security-Policy, HSTS, nosniff and referrer-policy headers on all responses; fonts bundled rather than loaded from a third party.
- Instance URL stored only from signed-in requests.
- State-changing dashboard requests require same-origin.
- Tokens and Provider App credentials encrypted with AES-GCM using keys derived from `ENCRYPTION_KEY`.

### Delivery phases

1. This spec.
2. Interfaces as reviewed TypeScript: Provider (with guide, limits, options and step types), domain types, internal API types, MCP tool schemas, Notifier, migrations runner contract.
3. UX designs in Claude Design on mock data: public setup page, sign-in, Providers grid, Provider App setup wizard, Accounts, composer (including YouTube and TikTok specifics), posts list and post detail, Settings (time zone, email, MCP clients). Light and dark, desktop and mobile.
4. Implementation, broken into tickets with the interface tickets first.

## Testing Decisions

- Good tests exercise external behaviour through a public seam and assert on what a user or network would observe (HTTP responses, rows a later request reads back, calls made to a network, emails sent), never on private helpers or internal call order.
- **Seam 1: the Worker boundary.** Tests drive the Worker's request handler, its cron handler and Delivery alarms, with an in-memory D1 double, R2 and KV doubles, in-memory Durable Objects and a faked outbound fetch. This one seam covers sign-in and the allowlist, the internal API, the MCP server and its OAuth flow, scheduling, budgets, retries (automatic and manual), never-post-twice, media deletion, notifications and migrations from an empty database.
- **Seam 2: the Provider contract.** A shared contract suite runs every Provider through the Provider interface against recorded network responses served by a faked fetch: connect, refresh, a text post, image posts, a chunked video upload with interruptions, rate-limit responses and error mapping. A new Provider must pass it.
- Migrations: every migration is applied from an empty database in CI, and from each released version's schema to the latest.
- Prior art in the earlier scheduler: the D1 double on node:sqlite with D1's bound-parameter cap and an in-memory Durable Object namespace; scheduler tests that drive Delivery alarms; per-platform tests with a faked fetch; the v1 API tests for idempotency; and the end-to-end smoke script against a running instance.
- The UX is verified against the approved designs; the end-to-end smoke script is extended to sign-in, MCP and a Bluesky post against a test account.

## Out of Scope

- Multi-tenant use (separate data per user), roles and permissions.
- Several Provider Apps for one Provider.
- Compatibility with the earlier scheduler's public API, its CLI or its npm MCP package; API keys.
- Migrating data from deployments of the earlier scheduler.
- Analytics, inbox, comments, auto-plug, auto-repost, recurring posts, webhooks and a calendar view.
- Email through third-party providers, or email without a domain on Cloudflare.
- Re-publishing media after it has been deleted; using another network's copy as upload input.
- Files other than the accepted image and video types; files over 100 MB.
- Paid Cloudflare features.

## Further Notes

- **Confirmed 2026-12-17** when the user approved ticket 01's interfaces and their review guide, which listed these as open (the user can still reopen any): the name **fanout** (Q10); keep private until v1 then public (Q11); allowlist as a deploy-time secret (Q12); sign-in app credentials as secrets with a public, input-free setup page (Q13); the media deletion rules (Q14); platform URLs plus browser thumbnail as the record (Q15); bundled versioned migrations (Q16); budget-based rate-limit control (Q17); YouTube Testing vs In production guidance (Q18); the eight UX screens with a list instead of a calendar (Q19); retry counting and exceptions (Q20); Retry button behaviour (Q21); notification triggers and batching (Q22); notification recipients (Q24); how email is switched on (Q25); the step-based Provider interface, single options schema, guide-as-data and MCP tool list (Q26–Q29). Coding standards, glossary and the worker/ web/ shared/ folder layout were approved with ticket 01.
- **Decided 2026-12-17** (the last open questions from ticket 01): text can differ per Provider only, not per Account, for now; thumbnails are a shrunk image or a video's first frame, made in the browser, with MCP uploads filled in by the dashboard later or shown as a plain tile; `Delivery` and `Step` keep their names.
- **Facts to re-verify before the relevant ticket:** whether YouTube's upload scope needs Google verification for an app In production; LinkedIn Posts API daily limits (unpublished); Bluesky daily video limits (read from the network at runtime); Instagram's publishing limit (docs say both 50 and 100; read from the network); whether a `send_email` binding without a domain breaks deployment; whether the stateless MCP handler needs a Durable Object.
- Research was done on 2026-12-17; network rules change often, so each Provider ticket should start by re-reading that network's current documentation.
- X is pay-per-use (about $0.015 per post, $0.20 with a link); the setup guide must say so.
- This spec is tracked in the current folder's local tracker; implementation happens in the new repository.
