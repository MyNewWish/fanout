# 13: X provider

**What to build:** X with OAuth, chunked media and the pay-per-use note in its guide.

**Blocked by:** 08, 11, 12

**Status:** done (PR #8)

- [x] Passes the contract suite

## Notes

- Also brought Provider Apps (encrypted, secrets never returned) and the OAuth connect flow (single-use state + PKCE, `/oauth/:id/callback`) that every OAuth Provider uses.
- X never posts twice: the create runs in its own Step and first looks up the account's posts since that phase began; an unconfirmed create is checked again, never sent blind.
- The cron renews only logins with a renewal deadline (reconnect_at); X's 2-hour tokens renew just before a Step.
