# Fanout

A self-hosted social media scheduler that runs on your own Cloudflare account, on the free plan. Write a post once and send it to many accounts on Bluesky, X, LinkedIn, Threads, Instagram, Facebook Pages, TikTok and YouTube, from the dashboard or from an AI assistant over MCP.

- Schedule posts or send them now, with images and video, to several accounts on each network.
- Fanout keeps to each network's limits: it waits rather than go over, and tells you why.
- Failed posts retry three times, then show in the dashboard (and by email, if you set it up). **Try again** makes one more attempt.
- Only the email addresses you allow can sign in, with GitHub or Google.
- AI assistants such as Claude connect at `https://<your-fanout>/mcp` and ask you to approve them in the browser.

> **Status: v0.1.0, not tested in the real world yet.** Every feature passes its automated tests (317 of them, against fake versions of each network), but no one has yet deployed this release with the button or posted to real accounts with it. Expect rough edges, and please report them.
>
> Fanout was specified, designed and built by Claude Code in one day, with a human only making decisions. [How it was built](docs/how-it-was-built.md).

## Deploy

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/MyNewWish/fanout)

The button forks this repo into your GitHub account and deploys it to your Cloudflare account on the Workers Free plan. It creates the D1 database, R2 bucket and KV namespace for you, and asks for two values:

- **ALLOWED_EMAILS**: who may sign in, separated by commas.
- **ENCRYPTION_KEY**: a long random string, for example from `openssl rand -base64 32`. Keep it safe: changing it later disconnects every account.

### Or from a terminal

You need Node 22.22 or later and a free Cloudflare account.

```sh
git clone https://github.com/MyNewWish/fanout.git
cd fanout
npm install
npm run setup
```

`npm run setup` logs you in to Cloudflare, asks which email addresses may sign in, deploys, and saves the secrets. It creates a D1 database, an R2 bucket and a KV namespace on your account. Run it again any time; it never replaces your encryption key.

### After deploying

1. **Sign-in.** Open your Fanout's URL. Until a sign-in app exists, it shows a setup page with the exact callback URLs and the steps to create a GitHub or Google sign-in app. Save its ID and secret as the secrets `AUTH_GITHUB_ID` and `AUTH_GITHUB_SECRET` (or `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`) in the Cloudflare dashboard, under **Worker › Settings › Variables and Secrets**.
2. **Networks.** Sign in and open **Providers**. Each network has a step-by-step guide for creating its developer app, with your URLs filled in. Then connect your accounts.
3. **Email alerts (optional).** With a domain on Cloudflare, see **Settings › Email alerts**.
4. **Check it.** `npm run smoke -- https://<your-fanout>` checks the dashboard, the sign-in wall and the MCP server. With `FANOUT_SESSION` (your session cookie, `name=value`) it also authorises an MCP client and revokes it again. With `BLUESKY_HANDLE` and `BLUESKY_APP_PASSWORD` for a test account, it also publishes one post.

Updates: pull the latest code and deploy again. The database upgrades itself on the first request.

## Providers

Each network needs its own developer app, which you create once. The dashboard's **Providers** page walks you through it with your URLs filled in. The same steps are in [docs/providers](docs/providers/README.md).

## Develop

```sh
cp .dev.vars.example .dev.vars   # then fill it in
npm run dev                      # builds the dashboard and runs the Worker on http://localhost:8787
npm run check                    # typecheck, tests, build and a dry-run bundle, as CI runs them
```

| Folder | What's in it |
|---|---|
| `worker/` | The Cloudflare Worker: API, scheduler, Providers, MCP server |
| `web/` | The dashboard (React, Tailwind, Vite) |
| `shared/` | Types and constants both sides use |
| `migrations/` | Database migrations, applied by the Worker on the first request after a deploy |
| `scripts/` | The guided setup |
| `docs/providers/` | Provider setup guides, generated from each Provider's guide data by `npm run docs` |

Read [CODING_STANDARDS.md](CODING_STANDARDS.md) and [GLOSSARY.md](GLOSSARY.md) before changing code. Every source file starts with the license header in section 8 of the standards.

## Contributing

Every source file starts with the license header in section 8 of [CODING_STANDARDS.md](CODING_STANDARDS.md); `npm run lint` (part of `npm run check` and CI) fails when one is missing. The Provider docs are generated: after changing a Provider's guide, run `npm run docs`, or the tests fail. Contributions are accepted under the same AGPL-3.0 license.

## License

Copyright (c) 2026 [MyNewWish LLC](https://mynewwish.com). Licensed under the [GNU Affero General Public License v3.0 only](LICENSE).
