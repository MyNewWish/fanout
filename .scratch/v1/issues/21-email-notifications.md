# 21: Optional email notifications

**What to build:** Cloudflare Email Service only; off unless configured; 10-minute batching; Settings card and test email.

**Blocked by:** 10, 12

**Status:** done (PR #16)

- [x] Without configuration nothing errors
- [x] Batched email sent on failures

## Notes

- `createEmailNotifier` implements `Notifier` with the structured `env.EMAIL.send({...})`. It is off unless both the `EMAIL` binding and `EMAIL_FROM` are set, and recipients come from `NOTIFY_EMAILS`, falling back to `ALLOWED_EMAILS`.
- The cron sends once the oldest alert not yet emailed is 10 minutes old. Rows are marked only after a successful send. Alerts older than a day are never emailed.
- The Settings card follows the design. The test email turns Email Service error codes into plain words.
- Whether a deploy breaks with a binding but no domain is unanswered in the docs. The binding stays out of the default config (shown as a comment), so the Deploy button doesn't depend on it.
