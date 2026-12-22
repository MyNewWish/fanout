# 05: Clean up after an email leaves the Allowlist

Spec: `../spec.md` (section "Cleaning up after a removed email"; user stories 17 to 27).

**What to build:** a migration (next number, plus its line in the migration list) for the emails that have approved an AI client, filled from AI client usage and from Activity entries for approvals; approving a client records the email before the grant is created; a cron step that, for each recorded email no longer allowed, revokes its grants, deletes its usage rows and removes the recorded email last, and that deletes sessions of emails that aren't allowed. It is skipped while there is any configuration problem with `ALLOWED_EMAILS`. The docs say what happens when an email is removed, that one re-added between two cron runs keeps its approvals, and that an old, never-used approval from before the upgrade can't be found.

**Blocked by:** none

**Status:** ready-for-agent

- [ ] After an email is removed and the cron runs, its grants, usage rows and sessions are gone, and adding the email back doesn't restore them
- [ ] Other people's clients and sessions keep working
- [ ] Access is still refused on the next request, before the cron runs
- [ ] A missing or malformed `ALLOWED_EMAILS` removes nothing
- [ ] When KV fails partway, the next run finishes the clean-up
- [ ] With nobody removed, the step makes no KV calls
- [ ] The removed person's Posts, Accounts and Activity stay
- [ ] The log says how many emails were cleaned up and never which
- [ ] The migration fills the approvers from existing usage and Activity, and applies from empty
- [ ] Each regression test is seen to fail on the old code first; `npm run check` passes
