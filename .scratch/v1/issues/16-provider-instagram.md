# 16: Instagram provider

**What to build:** Instagram with publishing-limit reads.

**Blocked by:** 15

**Status:** done (PR #11)

- [x] Passes the contract suite

## Notes

- Reuses the shared Meta container flow from ticket 15.
- Also added the composer's generic post-options card (driven by each Provider's options JSON Schema); YouTube, TikTok and Facebook reuse it.
- Meta's docs give both 50 and 100 posts a day; 100 is declared, the live `content_publishing_limit` decides.
