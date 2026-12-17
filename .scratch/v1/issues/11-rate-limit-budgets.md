# 11: Rate-limit budgets

**What to build:** Declared and network-read limits, postponing instead of failing, honouring Retry-After, remaining budget per Account.

**Blocked by:** 10

**Status:** done (PR #6)

- [x] A delivery over budget is postponed with a reason and runs when allowed
- [x] Postponement does not count as an attempt

## Notes

- Merged as PR #6.
- A post is reserved against the Budget when its attempt starts, and released if the attempt fails.
- Live network limits (`readAllowance`) are wired in but have no tests until Threads and Instagram (tickets 15 and 16).
