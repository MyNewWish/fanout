# 12: Token refresh and expiry warnings

**What to build:** Serialised per-Account refresh, proactive refresh from cron, 7-day expiry warnings, reconnect flow.

**Blocked by:** 10

**Status:** done (PR #7)

- [x] Tokens refresh without any post due
- [x] Concurrent refreshes happen once

## Notes

- Merged as PR #7.
- Bluesky has no `tokenRefresh`: it renews its short session inside each Step. The tests use a test-only Provider added through `vi.mock`, until X (ticket 13).
- `reconnect_at` is now recorded per login when connecting and renewing.
