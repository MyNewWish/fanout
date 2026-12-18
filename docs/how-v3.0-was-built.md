# How Fanout v3.0 was built: Connectors, no YouTube, and a deploy that works on any account

v3.0 is a breaking release. It renames the core idea of the app, drops a network, and changes how Fanout is deployed. As in earlier releases ([v1.0](how-v1.0-was-built.md), [v1.1](how-v1.1-was-built.md), [v2.0](how-v2.0-was-built.md)), Claude Code wrote, tested and merged all of it in one session. I asked questions, made the naming and deployment decisions, ran the Deploy button and pasted back what Cloudflare said.

## What changed in v3.0

- **Provider is now Connector** (#14), the word Claude and most automation tools use for an integration. The rename covers the code, the `/api/connectors` routes, the `list_connectors` MCP tool, the UI, the docs and the database. The connected thing stays **Account**. "Provider" is kept only for sign-in providers (Google, GitHub). See [ADR 0001](adr/0001-connector-name-and-fresh-deployment.md).
- **YouTube is removed** (#14), together with five features only it used: per-post cost estimates, quota-unit Budgets, Pacific-midnight resets, custom login-expiry warnings and options that point at an uploaded image. About 1,080 lines went.
- **v3.0 needs a new deployment** (#14). It can't upgrade a v2 database. Instead of failing on every request, it refuses a v2 database with a message: delete it, remove the Worker's `DB` binding, then run a new build.
- **The Deploy button works without R2 or email** (#15). The button reads `wrangler.jsonc` and refuses R2 on accounts that haven't enabled it, so the default config has no R2 bucket and no email binding. Two environments add them without code changes: `npx wrangler deploy --env r2` (uploads) and `--env r2andemail` (uploads and Notification emails). Without R2, Fanout posts text and says plainly that uploads are off.
- **A dismissed configuration banner stays dismissed** until its warnings change.

Since v2.0: 148 files changed, 1,608 lines added and 2,440 removed. Tests went from 431 to 419, because YouTube's tests went with it.

## What was tested for real

The pull-request builds passed on Cloudflare Workers Builds. Deploying with the Deploy button on an account without R2 is what led to #15: the button's setup page stopped with "Please enable R2". Running Fanout without R2, and the `--env` deploys, are covered by automated tests and dry-run deploys, but not yet by a real deployment.

## What took the time

Most of the session went on deployment, not the rename. The rename and YouTube removal were mechanical and done early. Then each step of a real redeploy turned up something new about how Cloudflare and wrangler behave:

1. **Deleting the old database wasn't enough.** wrangler looked up the database the Worker was still bound to and failed with 7404. The fix was to remove the binding too.
2. **Redeploying an existing version doesn't recreate resources.** Only a new build does.
3. **A KV namespace left by a failed deploy blocks every later deploy.** wrangler can't adopt one by name.
4. **The Deploy button checks R2 itself, before any build runs.** A deploy script couldn't get around it, so R2 had to leave the default config.

Claude first built a deploy script that detected R2 and reused the leftover KV namespace. I chose the simpler design instead: the button deploys the default, and anyone who wants uploads or email deploys with `--env`. So the script was removed again.

## Tokens and cost

From Claude Code's `/cost` at the end of the session:

| | Input | Output | Cache reads | Cache writes | Cost |
|---|---|---|---|---|---|
| Opus 5.5 | 7.4 k | 157.7 k | 48.8 M | 441.6 k | $16.02 |
| Haiku 5.5 (2 web searches) | 60.9 k | 3.4 k | 0 | 0 | $0.03 |
| **Total** | | **161 k** | **48.8 M** | | **$16.05** |

API time was 25 min 6 s, over 3 h 26 min of wall time. 99% of input tokens came from the prompt cache. `/cost` reported "74 lines added, 1 removed", but it only counts lines changed with the file-edit tools. Most edits here were scripted renames, so the git numbers above are the real ones.

## What isn't done

- **A real deploy without R2, and a real `--env r2andemail` deploy.**
- **Real posts to X, Bluesky, Threads, Instagram and TikTok.**
- **Notification emails**, which need a domain on Cloudflare.
- **Deleting a Post removes it from Fanout only.** It stays on the networks where it was posted.
