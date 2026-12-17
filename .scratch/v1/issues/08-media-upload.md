# 08: Media upload and Bluesky media

**What to build:** Streamed uploads of the safe types up to 100 MB, browser thumbnails, signed media URLs, Bluesky images and chunked video.

**Blocked by:** 06

**Status:** done (PR #2)

- [x] Unsafe types rejected
- [x] Bluesky image and video posts publish
- [x] The browser makes a small WebP thumbnail at upload: a shrunk copy of an image, the first frame of a video
- [x] Media uploaded through MCP gets its thumbnail the next time the dashboard shows its Post; if the media is already deleted, the Post shows a plain image or video tile

## Notes

- Merged as PR #2.
- The browser sends width, height and video length as `x-width`, `x-height` and `x-duration-ms` headers on upload, so length limits can be checked.
- The thumbnail code (canvas, WebP) has no automated test: it can't run in Node and no browser was available.
- For 09: a Delivery whose media was deleted fails, but its retry block isn't set to media_deleted yet.
