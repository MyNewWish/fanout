# 15: Threads provider (and shared Meta code)

**What to build:** Threads plus shared Graph API helpers.

**Blocked by:** 08, 11, 12

**Status:** done (PR #10)

- [x] Passes the contract suite
- [x] Reads the network's publishing limit

## Notes

- Shared Meta code lives in `worker/providers/meta/graph.ts`: Graph errors and the container flow. Never-post-twice works by asking the container (PUBLISHED), so Instagram reuses it as is.
- The publishing limit is read at most once an hour and isn't decremented locally between reads; Fanout's own 250-per-day count guards in between.
- Scheduler change: automatic retries now resume from the last saved state, as the contract suite assumed and the spec asks for uploads.
