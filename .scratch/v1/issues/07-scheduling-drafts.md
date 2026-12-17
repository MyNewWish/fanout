# 07: Scheduling and drafts

**What to build:** Time-zone scheduling, drafts, edit, reschedule and delete, and the cron re-arming missing alarms.

**Blocked by:** 06

**Status:** done (PR #1)

- [x] Scheduled posts publish at the chosen time
- [x] Edits and deletes before publishing take effect
- [x] Lost alarms are re-armed

## Notes

- Merged as PR #1. From this ticket on, each ticket goes through a PR (the user's request, 2026-12-17).
- A draft may be unfinished; it is checked when scheduled. Edits lock the Post first so they can't race a publish.
- The cron re-arms at most 40 overdue Deliveries per run (Free plan subrequest limit).
