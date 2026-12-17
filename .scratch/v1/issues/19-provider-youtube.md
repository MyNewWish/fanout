# 19: YouTube provider

**What to build:** Resumable chunked upload with resume, options, custom thumbnail, Shorts explanation, Testing vs In production guide.

**Blocked by:** 08, 11, 12

**Status:** done (PR #14)

- [x] Passes the contract suite
- [x] Interrupted upload resumes

## Notes

- Uploads use 8 MB chunks, four per Step. Each Step first asks YouTube how many bytes it holds, so a dropped chunk resumes and nothing is sent twice. An expired session starts a new one, and starting a session goes through `runOnce`.
- Options: title (required), visibility, made for kids, tags, category, and a custom thumbnail. The thumbnail is set after processing succeeds. If YouTube refuses it, the video stays published.
- A schema option marked `x-media: "image"` holds an uploaded image. The image is attached to the Post and handed to Steps as `optionMedia`, deleted with the Post's media, and dropped from duplicates. The composer shows an image picker for these options.
- Budgets: 100 uploads and 10,000 units a day, reset at midnight PT. A thumbnail costs 50 units and is included in `estimateCost`.
- Testing logins get a 7-day deadline, set by the app's "Publishing status" field, and are warned one day ahead (new `TokenRefresh.expiryWarningMs`). `TokenRefresh.isRenewedInBackground` now decides which logins the cron renews.
- Browser check of the composer (TikTok and YouTube options), in light and dark at 1280 and 390 px, posting end to end against the real Worker. It found three small UI fixes, included in the PR.
