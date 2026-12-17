# 22: Generated provider docs

**What to build:** Provider setup docs generated from guide data.

**Blocked by:** 13, 14, 15, 16, 17, 18, 19

**Status:** done (PR #17)

- [x] Docs match the wizard

## Notes

- `docs/providers/<id>.md` and `README.md` are rendered by `worker/docs/provider-docs.ts` from the Provider module. A test compares them to the committed files, and `npm run docs` rewrites them.
- The limits wording is shared with the wizard (`shared/provider-limits.ts`), so "docs match the wizard" is enforced by code rather than by review.
