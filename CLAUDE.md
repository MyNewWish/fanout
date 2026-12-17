# CLAUDE.md

- Follow [CODING_STANDARDS.md](CODING_STANDARDS.md) and use the words in [GLOSSARY.md](GLOSSARY.md). Every source file starts with the license header (standards section 8).
- `npm run check` must pass before a commit: typecheck, tests, build and a dry-run bundle.
- Tests sit next to the code. They go through two seams only: the Worker boundary (`worker/index.ts` with the doubles in `worker/testing/`) and the Provider contract suite.
- A new migration is a new numbered file in `migrations/` plus a line in `worker/db/migration-list.ts`. Never edit a released migration.
  The Worker splits files more strictly than wrangler: each statement ends with `;` at the end of its line, `--` comments take whole lines, and no statement contains `;` (so no triggers).
