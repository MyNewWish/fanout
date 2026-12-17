# 17: Facebook Pages provider

**What to build:** Facebook Pages, several Pages per connect.

**Blocked by:** 15

**Status:** done (PR #12)

- [x] Passes the contract suite

## Notes

- Several Pages per connect; Page logins don't expire.
- The create goes through runOnce (ticket 14's guard).
- No declared posting limit: Meta publishes none for Pages; Graph's 429 and code 32 are retryable refusals.
