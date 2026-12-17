# 01: Activity log core, sign-in entries and the Activity page

Spec: `../spec.md` (sections "Data model", "Recording", "API", "Retention", "Dashboard").

**What to build:** the `activity` migration (next number, plus its line in the migration list); the Activity module (record, list); the actor built by middleware on the signed-in router; `sign_in`, `sign_in_refused` (allowed email only) and `sign_out` entries; `GET /api/activity` with cursor paging, filtered by the session email; 90-day deletion in the cron; the Activity page and nav item; best-effort writes; glossary entries for Activity and Activity entry.

**Blocked by:** none

**Status:** done

- [x] Sign-in through GitHub and Google records `sign_in`; a not-verified allowed email records `sign_in_refused`; a non-allowed email records nothing
- [x] Sign-out records `sign_out`
- [x] Two users each see only their own entries; paging returns each entry once, newest first
- [x] A removed email is refused by `GET /api/activity`
- [x] The cron deletes entries older than 90 days; a failed insert doesn't fail the action
- [x] The migration applies from empty and on top of v0.1.0's schema
