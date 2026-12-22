# 01: Keep sign-in state in the browser, not the database

Spec: `../spec.md` (section "Sign-in state moves to a cookie"; user stories 1, 2, 33 to 36).

**What to build:** a purpose argument on the crypto module's encrypt and decrypt functions, with the current purpose as the default; a 10-minute encrypted `__Host-` cookie holding the state token, sign-in provider, PKCE verifier, return path and expiry; the start route sets it instead of writing to D1; the callback checks it and clears it once its own sign-in ends. The shared sign-in test helper carries the cookie, so every other suite keeps working.

**Blocked by:** none

**Status:** done

- [x] Starting a sign-in many times adds no rows to D1; a callback with a missing or made-up state writes nothing
- [x] A sign-in finishes with its cookie, through GitHub and Google, and still returns to the page that asked for it
- [x] The callback answers `expired` without the cookie, with another browser's cookie, with a changed cookie, after 10 minutes, and for the other sign-in provider
- [x] The cookie is HttpOnly, Secure and SameSite=Lax, and is cleared once its own sign-in succeeds, is refused or expires; a callback for another sign-in leaves it
- [x] With two sign-ins started in one browser, the latest works and the older one answers `expired`
- [x] Accounts and Connector Apps saved before the change still decrypt
- [x] Each regression test is seen to fail on the old code first; `npm run check` passes
