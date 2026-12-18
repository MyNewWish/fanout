# How Fanout v1.1 was built: security hardening and scan fixes

![Claude Code usage for the v1.1 session: estimated cost $18.56, 41 min of API time over 1 h 10 min of wall time](images/v1.1-cost.png)

**Cost: $18.56** (Claude Code's estimate), about a fifth of v0.1.0's $91.03. Almost all of it is Opus 5.5: 268.2 k output tokens, 34.7 M cache reads, 1.1 M cache writes, $18.53. Haiku 5.5 cost $0.03. API time was 41 min, over 1 h 10 min of wall time. The screenshot was taken while the last background agent was still running, so the final figure is slightly higher.

v1.1 is a security release. It started as a review of v0.1.0 ("can anybody break in and steal my data?") and ended with two new features that close the gaps the review found. Like v0.1.0 ([how it was built](how-v1.0-was-built.md)), Claude Code wrote, tested and reviewed all of it. I asked questions and made the decisions.

## Why it was needed

The scan found **no way for an outsider to break in**:
- `npm audit` reported 0 vulnerabilities.
- Every data route refused both anonymous and cross-site requests.
- Sign-in, sessions, encryption and media links were sound.

But it found two gaps that made the instance hard to trust and hard to operate:

1. **No audit trail.** Nothing recorded who signed in, from where, or who (or which AI client) changed a Post, an Account or a Provider App secret. Sessions were deleted at sign-out, and Cloudflare's request logs carry no email and are kept for only a few days.
2. **Configuration was checked only for missing values.** Values that were present but wrong produced silence, or a misleading message:
   - **`ALLOWED_EMAILS`:** a list separated by `;` locked everyone out with "That email isn't allowed".
   - **`ENCRYPTION_KEY`, weak:** a key like `password` was accepted.
   - **`ENCRYPTION_KEY`, changed:** a changed key turned every saved login into a bare `OperationError` and a 500.
   - **Sign-in secret, wrong:** the page said "try again in a moment".

The scan also listed smaller hardening items. The key-strength check is now in v1.1; the rest are left for later:
- the sign-in state isn't tied to a browser cookie;
- AI clients have no permission scopes;
- every allowed email sees the same data.

## What changed in v1.1

- **Activity log.** The **Activity** page shows each person their own history, and nobody else's. It records:
  - sign-ins, sign-outs, and refused sign-ins that used their email;
  - every change made from the dashboard;
  - every change an approved AI client made over MCP, with the client's name.

  Each entry has the time, the IP and country, the browser or app, the target, and whether it worked. Entries are kept for 90 days. A new migration (`0009_activity.sql`) adds the table.
- **Configuration checks.** Every variable and binding is checked on each request and each cron run:
  - **Blocking problems** appear on the setup page.
  - **Warnings** appear in a dashboard banner, to signed-in users only.
  - **Every problem** is logged with a `fanout config:` prefix.
  - **A changed `ENCRYPTION_KEY`** is detected with a stored HMAC check. It is explained ("put the old key back"), raises one emailed Notification, and fails Deliveries with that reason.
  - **A sign-in app rejected by GitHub or Google** is named, together with the two variables to fix.
- **Strong keys made easy.**
  - `npm run generate-key` works on any OS.
  - For Deploy-button users, the setup page offers a key generated in the browser, with a Copy button.
- **Documentation.**
  - The README gains a **Configuration** reference table and the key guidance.
  - The Deploy button prompts, `.dev.vars.example` and the glossary are updated.
  - "Email alerts" becomes "Notification emails", as the glossary asks.
- **Dependencies.** The MCP SDK goes from 2.4.0 to 2.6.0, within the existing range.

Tests went from 317 to 406.

## The commands that did it

| Step | Command or skill | What it did |
|---|---|---|
| Dependency scan | `npm audit`, `npm outdated`, `npm update @modelcontextprotocol/server @modelcontextprotocol/client` | 0 vulnerabilities. Applied the one safe update. |
| Security scan | Reading the Worker's auth, session, crypto, media and MCP code, plus a throwaway route-probe test | Called all 45 routes through the real Worker, without a session and from another site. |
| Install skills | `/plugin` (mattpocock-skills, ponytail) | Added the spec, TDD and review skills. |
| Specs | `/mattpocock-skills:to-spec` | Wrote the Activity spec, then the configuration-check spec, from the conversation. It asked one question, to confirm the single test seam. |
| Build | `/mattpocock-skills:implement-spec` | Split the specs into 7 tickets with "blocked by" edges, then ran the steps below. |
| PR | `gh pr create --draft`, then ready for review | [PR #4](https://github.com/MyNewWish/fanout/pull/4) into `main`. |
| Release | tag `v1.1` on `main` after merge | |

## How it was achieved

The loop is the same as v0.1.0's: **spec → ticket graph → test-first implementation → review**. This time it ran **in parallel**.

1. **Specs from the conversation.** The security scan and the follow-up questions became the problem statements. Each spec fixes **one test seam**, the Worker boundary, so tests can't pass by testing internals.
2. **A ticket graph.** There were 7 tickets, specs and tickets now in [`.scratch/v1.1/`](../.scratch/v1.1/):
   - **Activity:** 01 core, 02 dashboard actions, 03 MCP actions.
   - **Configuration checks:** 01 checks, 02 key mismatch, 03 rejected sign-in app, 04 key generation and docs.
3. **Parallel implementers.** Each ticket on the frontier got its own agent:
   - each in its own git worktree;
   - each building test-first (the `tdd` skill);
   - each merging the integration branch before reporting.

   Up to three ran at once. The lead merged each finished ticket into `feat/activity-and-config-checks` and ran `npm run check`. Each merge unblocked the next tickets.
4. **A two-axis review.** One agent checked the coding standards and another checked the specs, in parallel (the `code-review` skill). They found 6 standards violations, about 8 smells and 6 spec problems. The worst on each side:
   - **Standards:** two tests reached past the Worker boundary.
   - **Specs:** the key-mismatch Notification was never emailed.
5. **One fix pass.** A single agent fixed every accepted finding, each behaviour fix test-first. The lead decided which findings to leave alone, and why:
   - the "alerts" wording was renamed separately, across the whole app;
   - Account ids are recorded only on `post_create`, as the Implementation section says.

## Time and cost

The whole session ran from 20:39 to about 22:00 UTC: **about 1 h 20 min** from the first question to the PR being ready. I sent 15 messages, and about 8 of them made decisions.

| Phase | Clock time |
|---|---|
| Deployment questions, dependency scan and update | 6 min |
| Security scan: auth, sign-in flow, route probe, audit-log question | 17 min |
| Two specs | 8 min |
| 7 tickets through 3 parallel waves, with merges | 30 min |
| Two-axis review and one fix pass | 15 min |
| "Notification emails" rename, v1.1 write-up, release | 5 min |

The agents together ran for about **69 minutes**, mostly at the same time:
- 7 implementers;
- 1 merger;
- 2 reviewers;
- 1 fixer.

They used about **1.1 M tokens**, on top of the lead session.

**Cost:** $18.56, as estimated by Claude Code (screenshot at the top). That is about a fifth of v0.1.0's $91.03, for a release that added about 3,200 lines and 89 tests.

## What isn't done

- **Real-world testing.** v1.1, like v0.1.0, hasn't been deployed with the Deploy button or posted to real accounts. That is still `.scratch/v1/issues/24-v1-release.md`.
- **Hardening for later:**
  - tie the sign-in state to a browser cookie;
  - add permission scopes for AI clients;
  - an owner view of everyone's Activity;
  - alerts for sign-ins from a new location.
