# 04: Sign-in and the public setup page

**What to build:** Input-free public setup page until a sign-in app is configured; GitHub and Google sign-in admitted only for verified emails in the allowlist; server-side sessions that sign-out ends; allowlist re-checked every request; instance URL stored only from signed-in requests.

**Blocked by:** 03

**Status:** done (2026-12-17)

- [x] Unlisted or unverified emails are refused
- [x] Sign-out and allowlist removal take effect immediately
- [x] Setup page has no inputs and disappears once configured
- [x] While `ALLOWED_EMAILS` or `ENCRYPTION_KEY` is missing (a fresh deploy before `npm run setup` saves them), nobody can sign in and the API answers only the public setup routes (found in the ticket 03 review)
