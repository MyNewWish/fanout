# 05: Provider registry, setup wizard and Bluesky Accounts

**What to build:** Providers grid, a setup wizard generated from guide data, connecting several labelled Bluesky Accounts, and the shared Provider contract test suite.

**Blocked by:** 04

**Status:** done (b085907)

- [x] Two Bluesky Accounts can be connected and labelled
- [x] Wizard renders from guide data
- [x] Contract suite runs against Bluesky

## Notes

- The wizard shows the guide's steps (what to do on the network), then adds its own: "Paste the app's keys" when the Provider needs an app, then "Connect an account". Guides stay plain data.
- The Provider App save route (PUT /api/providers/:id/app) arrives with ticket 13, the first Provider that needs an app.
- The pages were not tried in a browser: signing in needs a real GitHub or Google app.
