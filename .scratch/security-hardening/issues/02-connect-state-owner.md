# 02: Only the person who started connecting an Account can finish it

Spec: `../spec.md` (section "Connect state records who started it"; user stories 37, 38).

**What to build:** the connect state stored in D1 also records the email that started it; the connect callback refuses any other email, and a state with no email, with the existing "expired" message.

**Blocked by:** none

**Status:** ready-for-agent

- [ ] A second allowed user can't finish the first one's connection, and no Account is saved
- [ ] The person who started it can still connect, and a state still works only once
- [ ] A state saved before the upgrade, with no email, is refused
- [ ] A browser without a session is still sent to sign in, and connects nothing
- [ ] Each regression test is seen to fail on the old code first; `npm run check` passes
