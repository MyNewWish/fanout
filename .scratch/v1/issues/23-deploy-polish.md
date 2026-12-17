# 23: Deploy button and setup polish

**What to build:** Example env file and prompt descriptions, README, extended smoke test, verified fresh free-plan deploy.

**Blocked by:** 20, 21, 22

**Status:** done (PR #18); the one-click check waits for ticket 24

- [ ] One-click deploy works from a public fork

## Notes

- README covers the Deploy button, the terminal setup and the steps after deploying. `.dev.vars.example` prompts only `ALLOWED_EMAILS` and `ENCRYPTION_KEY`; the sign-in and email secrets are listed as comments.
- `npm run smoke -- <url>` checks the public surface. With `FANOUT_SESSION` it adds sign-in and an MCP authorise/revoke; with a Bluesky test account it adds one post. A test runs the script against the Worker, and it passed against `wrangler dev`.
- The criterion stays unchecked: a one-click deploy from a public fork can only be checked once the repo is public (ticket 24, the owner's step). After that, deploy with the button and run `npm run smoke` against the new URL.
