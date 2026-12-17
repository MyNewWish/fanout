# 01: Configuration problems: checks, setup page, banner and logs

Spec: `../spec.md` (sections "Configuration check module", "Where problems are shown").

**What to build:** the check module and every check except the key match (ticket 02): Allowlist format, key length (blocking on a fresh instance, warning once an Account or Provider App exists), sign-in pairs, email settings, bindings. The setup state carries problems instead of `missingSecrets`. `/api/setup` shows blocking problems only while sign-in doesn't work; the bootstrap carries all of them; dashboard warning banner; setup page lists blocking problems; `fanout config:` logging once per isolate and on each cron run.

**Blocked by:** none

**Status:** ready-for-agent

- [ ] Each bad value in the spec's table yields its problem, named by variable, with no part of the value in it
- [ ] A weak key is blocking on a fresh instance and a warning once an Account exists
- [ ] Unsigned visitors to a working instance see no warnings; signed-in users do
- [ ] Each problem is logged once per isolate and on every cron run
