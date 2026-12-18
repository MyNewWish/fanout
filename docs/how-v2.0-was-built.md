# How Fanout v2.0 was built: the first real deployment, and Company Pages

v2.0 is the release where Fanout left the test suite. v0.1.0 ([how it was built](how-v1.0-was-built.md)) and v1.1 ([how it was built](how-v1.1-was-built.md)) had only been run against fake versions of each network. For v2.0 I deployed it with the Deploy button, connected real accounts and posted to them. Every problem that turned up was fixed by Claude Code, which also wrote, tested and merged the code. I wrote no code. I clicked through Cloudflare, Meta, LinkedIn, Google and X developer consoles, pasted errors back, and made decisions.

## What changed in v2.0

- **Deploy-button fixes (#5).** `ALLOWED_EMAILS` and `ENCRYPTION_KEY` are set after the first deploy instead of being asked for up front, so the button asks for nothing. The README gained a troubleshooting section for the two failures I hit: R2 not enabled, and a KV namespace left behind by a failed first deploy.
- **Facebook Business portfolios (#7).** Pages owned by a Business portfolio weren't listed until Fanout asked for `business_management`.
- **Dashboard variables survive deploys (#8).** `keep_vars` stops each deploy from deleting the variables set in the Cloudflare dashboard. Only real secrets need **Type: Secret**.
- **Setup page (#9).** Links straight to the right Cloudflare dashboard pages.
- **Company Pages (#10).** Two new Providers, **LinkedIn Pages** (through the Community Management API) and **Facebook Business Pages**. The existing ones were renamed **LinkedIn (personal)** and **Facebook Pages**.
- **Media storage limit (#6).** R2 bills past its free 10 GB rather than stopping, so Fanout refuses uploads past **1 GB** by default, raised with `MEDIA_STORAGE_LIMIT_GB`. Usage is tracked in the database, so checking it costs no R2 operations.

Tests went from 406 to 431.

## What was tested for real

See [What's been tested](../README.md#whats-been-tested) in the README. In short: Facebook (personal Pages and Business Pages), LinkedIn (profile and Company Page) and YouTube (videos to two channels) posted successfully. Claude used Fanout's MCP server to work with it. X wasn't tested, because X charges for every post from prepaid credits.

## Where the time went

Measured from the session logs, from the v1.1 release to this write-up. **Active** counts only stretches with no gap longer than 5 minutes, so it leaves out the time I spent in the networks' consoles or away. **Messages** are the ones I typed.

| Task | Wall time | Claude active | Subagents active | My messages |
|---|---|---|---|---|
| Deploy fixes: secrets after deploy, troubleshooting (#5) | 37 min | 37 min | | 10 |
| Questions: variables, sign-in checks, the `/media/` flow, deciding the storage limit | 51 min | 28 min | | 8 |
| X developer app, Facebook connect, Business portfolios (#7) | 1 h 47 min | 15 min | | 5 |
| Keep dashboard variables, setup page links (#8, #9) | 16 min | 14 min | | 6 |
| Company Pages (#10) and the 1 GB Media limit (#6) | 2 h 51 min | 41 min | 18 min | 14 |
| Real-world testing: Google sign-in, cron timing | 57 min | 18 min | | 6 |
| Local development questions, this write-up | 18 min | 5 min | | 3 |
| **Total** | **about 7.5 h** | **about 2 h 40 min** | **18 min** | **52** |

Most of the wall time was mine: creating developer apps, waiting for Meta and Google to accept settings, and posting test messages. Claude was active for about a third of it.

## Tokens and cost

All Opus 5.5, counted from the session logs, subagents included, each API response once:

| | Output | Cache reads | Cache writes | Fresh input | API calls |
|---|---|---|---|---|---|
| v2.0 work | 163 k | 35.5 M | 0.95 M | 668 | 271 |
| Release session (docs, Chinese README, promote workflow) | 32 k | 4.5 M | 97 k | 118 | 51 |
| **Total** | **195 k** | **40 M** | **1.05 M** | **786** | **322** |

Almost all of it is cache reads: each call re-reads the conversation and code already in context. **Cost: about $15–18**, estimated by comparing with v1.1's tokens and its measured $18.56; no cost screenshot was taken for v2.0.

## What isn't done

- **Real posts to X, Bluesky, Threads, Instagram and TikTok.**
- **Notification emails**, which need a domain on Cloudflare.
- **Deleting a Post removes it from Fanout only.** It stays on the networks where it was posted; no Provider can delete a published post yet.
- **YouTube logins last 7 days** while the Google app is in testing, so YouTube Accounts need reconnecting each week until the app is published.
