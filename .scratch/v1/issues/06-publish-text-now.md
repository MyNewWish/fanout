# 06: Publish a text post now (Bluesky)

**What to build:** Composer, Posts and Deliveries, a Durable Object alarm per Delivery running Steps, the outcome journal that prevents double posting, posts list and post detail.

**Blocked by:** 05

**Status:** done (73cd0cc)

- [x] A text post publishes to two Bluesky Accounts
- [x] A crash after the network accepted a post never posts it again

## Notes

- Only "now" is accepted; drafts and scheduled times come with 07. Every failed Step is final; automatic retries come with 10.
- A mutation check confirmed the two never-post-twice tests fail when the journal is switched off.
- The pages were not tried in a browser: signing in needs a real GitHub or Google app.
- Review fixes in 9ce3d5b. The user approved adding the `Row` type suffix to CODING_STANDARDS.md (2026-12-17).
