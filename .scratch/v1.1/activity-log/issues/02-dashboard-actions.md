# 02: Record dashboard actions and AI client approvals

Spec: `../spec.md` (section "Actions recorded").

**What to build:** entries for every state-changing dashboard route (Posts, Accounts including OAuth connect completion, Provider Apps, Settings, Media upload) and for approving, denying and revoking AI clients. Provider App entries contain no values. A table-driven test walks every state-changing dashboard route.

**Blocked by:** 01

**Status:** done

- [x] Each state-changing route records exactly one entry with the right action and target
- [x] A new state-changing route without an entry fails the table test
- [x] AI client approve, deny and revoke are recorded
