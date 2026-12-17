# 18: TikTok provider

**What to build:** TikTok video with creator-info rules enforced in the composer.

**Blocked by:** 08, 11, 12

**Status:** done (PR #13)

- [x] Passes the contract suite
- [x] Composer follows TikTok UX rules

## Notes

- Composer hints drive TikTok's rules: creator shown, privacy limited and with no default, interactions off by default and disabled where the creator turned them off, music-usage consent and the unaudited-app notice.
- Commercial-content disclosure (brand content toggles) isn't in the approved design or spec; add it before submitting a TikTok app for audit if TikTok asks.
- Photo posts aren't supported (TikTok pulls photos only from a verified domain).
