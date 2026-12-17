# 02: Detect a changed ENCRYPTION_KEY

Spec: `../spec.md` (section "Detecting a changed ENCRYPTION_KEY").

**What to build:** the key check (an HMAC stored in the settings table), the blocking key-mismatch problem, a specific key-mismatch error from the Account and Provider App stores in place of the raw `OperationError`, a clear API error code, the Delivery failure reason, and one deduplicated Notification.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Swapping the key after saving an Account and a Provider App reports a blocking mismatch
- [ ] The API returns the key-mismatch error; a due Delivery fails with that reason; exactly one Notification
- [ ] Restoring the key clears all of it
- [ ] An instance upgraded from v0.1.0 stores the key check on its first successful decrypt
