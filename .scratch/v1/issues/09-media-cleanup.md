# 09: Media cleanup

**What to build:** Delete media once every Delivery published; keep for failed posts up to 30 days; remove unattached uploads after 24 h; media-deleted state; text-only post-again.

**Blocked by:** 08

**Status:** done (PR #3)

- [x] R2 object gone after full publish
- [x] Thumbnail and platform links remain

## Notes

- Merged as PR #3.
- "30 days" is counted from the Post's last attempt (`posts.updated_at`), so a retry restarts the 30 days.
- The cron cleans at most 20 Posts and 200 stray uploads per run.
