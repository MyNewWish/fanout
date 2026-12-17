# 03: New repo and a working skeleton

**What to build:** Following the coding standards, glossary and folder layout (worker/, web/, shared/) approved in 01 (every source file starts with the MyNewWish license header, standards section 8): a new private repo with Hono, React, Tailwind and Vite; bundled versioned migrations applied on first request with a lock; security headers and bundled fonts; CI (typecheck, tests, build, bundle dry-run); guided terminal setup deploys an empty app.

**Blocked by:** 01, 02

**Status:** done (2026-12-17; the real deploy check was waived by the user)

- [ ] Fresh deploy on the free plan serves the app
- [x] Migrations run once under concurrent first requests
- [x] CI green

## Notes

- Repo: https://github.com/MyNewWish/fanout (private). Code review done (standards and spec); findings fixed.
- **Approved 2026-12-17** from the review: the migration lock is the ledger row written in the same D1 batch as the schema change (the contract comment now says so); `0001_initial.sql` creates only `settings`, and each later ticket adds its tables in its own migration file; the coding standards allow the default exports tools require (Worker entry, Vite and Vitest configs, `*.sql` declarations).
- The allowlist gap during a first `npm run setup` (deploy before the secrets are saved) is closed in ticket 04.
