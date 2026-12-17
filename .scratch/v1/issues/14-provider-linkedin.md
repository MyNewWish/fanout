# 14: LinkedIn provider

**What to build:** LinkedIn personal posts with images and video.

**Blocked by:** 08, 11, 12

**Status:** done (PR #9)

- [x] Passes the contract suite

## Notes

- LinkedIn can't be asked whether a post exists (w_member_social can't list posts), so this ticket added `StepContext.runOnce`: a scheduler-owned guard that marks a call started in the Delivery's storage before sending and saves its answer after. A crash or lost connection mid-call fails as "check the profile", never a second send.
- Daily limits (150 per member, 100,000 per app, UTC) come from the Share on LinkedIn page, which documents the older ugcPosts API; re-check if LinkedIn publishes Posts API limits.
