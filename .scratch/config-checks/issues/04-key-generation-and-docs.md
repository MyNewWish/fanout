# 04: Key generation and documentation

Spec: `../spec.md` (sections "Generating a key", "Documentation and guidance to update").

**What to build:** `npm run generate-key`; a browser-generated key with a Copy button on the setup page when the key is missing or too short on a fresh instance; README Deploy section and new Configuration reference table; the Deploy button prompts in `package.json`; `.dev.vars.example`; setup and Settings page wording matching the README; `GLOSSARY.md` entry for Configuration problem.

**Blocked by:** 01, 02, 03

**Status:** ready-for-agent

- [ ] `npm run generate-key` prints a value that decodes to 32 bytes (tested with the setup script tests)
- [ ] The setup page offers a generated key, never sent to the Worker
- [ ] Every document listed in the spec is updated and consistent
