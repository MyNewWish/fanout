# How Fanout v0.1.0 was built

![Claude Code usage for the v0.1.0 session: estimated cost $91.03, 2 h 51 min of API time over 17 h 21 min of wall time, 7,900 lines added and 504 removed](images/v1.0-cost.png)

**Cost: $91.03** (Claude Code's estimate), almost all Opus 5.5: 1.2 M output tokens, 200.4 M cache reads, 3.6 M cache writes. Haiku 5.5 cost $0.21. API time was 2 h 51 min, over 17 h 21 min of wall time.

Most people say AI code is *garbage in, garbage out*. Can that be broken?

This is one attempt. Fanout is a new product: a scheduler for eight social networks, a dashboard, OAuth sign-in and an MCP server. It was specified, designed and built by Claude Code in a single day. I wrote no code and reviewed no pull requests. I answered questions and approved two things.

The app isn't the point. The point is the **loop**: if the agent runs inside a good enough loop, it finishes the job by itself.

## Two ideas

- **Loop engineering.** Your job moves from writing code to building the loop the agent runs in:
  - a spec it can't misread;
  - tickets small enough to finish;
  - tests that say when a ticket is done;
  - CI that says when to merge.

  Garbage in is fixed *before* the loop starts, not by reviewing what comes out.
- **Graph engineering.** Tickets form a dependency graph, where each one lists the tickets that block it. The agent always works the *frontier*: any ticket whose blockers are done. That gives it a next step without asking you.

## The steps

1. **Explore.** I asked the agent questions about an earlier scheduler of mine until I knew what I wanted.
2. **Grill.** The agent interviewed me in rounds, giving a recommended answer for each question (the `grilling` skill). Most "garbage in" dies here.
3. **Spec.** 110 user stories, the decisions, and only **two test seams**: the Worker's HTTP boundary and a contract suite every Provider must pass (`to-spec`).
4. **Tickets.** 25 vertical slices with "blocked by" edges: the graph (`to-tickets`). They are in [`.scratch/v1/`](../.scratch/v1/).
5. **Human gates, up front only.** I approved the TypeScript interfaces, the coding standards and the UX designs. After that I made no more design decisions.
6. **The loop.** For each frontier ticket, the agent:
   - branches;
   - writes tests at the agreed seams, then the code;
   - runs the full check;
   - opens a PR, waits for CI and squash-merges it;
   - marks the ticket done with notes;
   - picks the next ticket.

   Every few tickets it also ran a two-axis review (coding standards and spec) in parallel subagents.
7. **Let go.** My last instruction was "continue until all tasks are complete". Tickets 10 to 23 (14 tickets, about 2.3 hours) ran with no message from me.
8. **Distrust green tests.** The agent didn't stop at passing tests:
   - It broke the code on purpose to prove a test would catch it (mutation checks).
   - It drove the real UI in a headless browser against the approved designs.
   - It ran the Worker in `wrangler dev`.

## Where the time went

These are the agent's active minutes, measured from the session log. They leave out about 9.5 hours when nothing was running: the agent was waiting for me, or the session was paused.

| # | Task | Minutes |
|---|---|---|
| | Explore and ask questions | 30 |
| | Grill, spec, tickets | 38 |
| 01 | Interfaces and coding standards (approved) | 23 |
| 02 | UX designs (approved) | 14 |
| 03 | Repo skeleton, CI, guided setup | 20 |
| 25, 04–06 | License headers, sign-in, Providers wizard and Bluesky, posting now | 26 |
| | Review of 05–06 and fixes | 10 |
| 07–09 | Scheduling, media upload, media cleanup | 23 |
| | Review of 07–09 and fixes | 9 |
| 10–12 | Retries, rate-limit budgets, token renewal | 22 |
| 13–18 | X, LinkedIn, Threads, Instagram, Facebook, TikTok | 50 |
| 19 | YouTube (resumable upload, quota) | 27 |
| 20 | MCP server with OAuth | 21 |
| 21–23 | Email alerts, generated docs, deploy and smoke test | 18 |
| | Cleanup and release | 22 |
| | **Total** | **about 6 hours** |

From the first question to the release took 17.5 hours. I sent about ten messages that made a decision.

## What made it work

- **Spend human time before the first line of code.** Grilling, plus approved interfaces and designs, is where a human adds the most.
- **Fix the test seams in the spec.** With only two seams, the agent can't "pass" by testing its own internals.
- **Make tests prove they can fail.** A mutation check on every important rule.
- **Tickets are the memory.** Each ticket's status and notes survive context compaction, so the agent picks up where it left off.
- **One PR per ticket.** It leaves a clean history and a rollback point for every step.

## What isn't done

v0.1.0 has not been tested in the real world. It has never been deployed with the Deploy button, and it has never posted to real accounts. That is ticket 24, and it needs a human.
