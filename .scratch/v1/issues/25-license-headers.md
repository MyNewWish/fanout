# 25: License header on every source file

**What to build:** Every source file in the repo carries the MyNewWish header from the coding standards (section 8: SPDX `AGPL-3.0-only` and `Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>`), and the build fails when one is missing, so no later ticket can forget it. The app shows the same owner: a footer on every screen with "© 2026 MyNewWish LLC", the AGPL licence and a link to the source code on GitHub (AGPL section 13 asks a network service to offer its source).

**Blocked by:** 03

**Status:** done (2026-12-17)

- [x] A header check script runs in `npm run lint` and in CI; it lists every source file without the header and exits non-zero
- [x] The check covers `.ts`, `.tsx`, `.js`, `.mjs`, `.css` and `.sql`, and skips JSON, Markdown, lock files, generated files and `node_modules`
- [x] Every existing source file has the header, and the check passes
- [x] A test proves the check fails on a file without the header and passes with it
- [x] The dashboard footer (and, from ticket 04, the public setup and sign-in pages) show "© 2026 MyNewWish LLC", "AGPL-3.0" and a GitHub icon linking to the source repo
- [x] `CONTRIBUTING.md` (or the README's contributing section) points to the rule
