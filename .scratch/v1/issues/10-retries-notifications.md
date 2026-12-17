# 10: Retries and dashboard notifications

**What to build:** Three automatic retries with exceptions for non-retryable and reconnect errors; Retry button making one attempt per click; Retry all; dashboard notifications.

**Blocked by:** 06

**Status:** done (PR #5)

- [x] Fourth failure raises a notification
- [x] Manual retry makes exactly one attempt and cannot double-send

## Notes

- Merged as PR #5.
- A needs-reconnect failure raises one `delivery_failed` notification, with "Reconnect the account" as its suggestion. Ticket 12 raises `account_needs_reconnect` when a token refresh finds a dead login outside publishing.
- The Notifications page has no approved design; it reuses the Posts list styling.
