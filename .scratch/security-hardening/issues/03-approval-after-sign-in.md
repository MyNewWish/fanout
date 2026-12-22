# 03: Ask for sign-in before an AI client's approval page

Spec: `../spec.md` (section "Approving an AI client"; user stories 3 to 5).

**What to build:** the authorize route checks the client's request, then the session; without a session it stores nothing and sends the browser to the sign-in page with the full authorize address as the return path. The sign-in page passes a return path from its query to the start route. The Worker's return-path check stays the only judge of what is safe. The MCP test helper signs in before it authorizes.

**Note from 01:** the return path travels in the sign-in cookie, and one longer than roughly 2,700 characters becomes "/". Authorize addresses are normally far shorter. Decided here: no special error. The user lands on the dashboard signed in, and starting again from the AI app then opens the approval page directly.

**Blocked by:** 01

**Status:** done

- [x] Without a session, the authorize route writes nothing to KV and redirects to the sign-in page
- [x] After signing in, the browser returns to the same authorize request and can approve the client
- [x] With a session, the approval page opens directly, as before
- [x] An invalid client request still gets its error, without being sent to sign in
- [x] A return path to another site, given to the sign-in page, ends at `/`
- [x] Checked in a real browser: sign in from an AI client's authorize address, then approve
- [x] Each regression test is seen to fail on the old code first; `npm run check` passes
