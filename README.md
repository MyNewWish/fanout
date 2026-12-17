# Fanout

A self-hosted social media scheduler that runs on your own Cloudflare account, on the free plan. Write a post once and send it to many accounts on Bluesky, X, LinkedIn, Threads, Instagram, Facebook Pages, TikTok and YouTube, from the dashboard or from an AI assistant over MCP.

> Early development. This version deploys an empty app; sign-in and posting arrive in the next versions.

## Deploy

You need Node 22.22 or later and a free Cloudflare account.

```sh
git clone https://github.com/MyNewWish/fanout.git
cd fanout
npm install
npm run setup
```

`npm run setup` logs you in to Cloudflare, asks which email addresses may sign in, deploys, and saves the secrets. It creates a D1 database, an R2 bucket and a KV namespace on your account. Run it again any time; it never replaces your encryption key.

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
