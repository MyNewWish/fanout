# Fanout

English | [简体中文](README.zh-CN.md)

A self-hosted social media scheduler that runs on your own Cloudflare account, on the free plan. Write a post once and send it to many accounts on Bluesky, X, LinkedIn (profiles and Company Pages), Threads, Instagram (through Instagram login or Facebook Business), Facebook (Pages and Business Pages) and TikTok, from the dashboard or from an AI assistant over MCP.

A lightweight alternative to [Postiz](https://postiz.com) and [TryPost](https://trypost.it): no server, no Docker, no database to run.

**Watch the 2.5-minute video:** Claude posts to three accounts and never sees a password.

[![Watch the Fanout video on YouTube](https://img.youtube.com/vi/R7QYojIhYo0/hqdefault.jpg)](https://www.youtube.com/watch?v=R7QYojIhYo0)

## Deploy

### Simple deploy

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/MyNewWish/fanout)

The button forks this repository and deploys it to your Cloudflare account. It works on any account and asks for nothing. This version posts **text only**: uploads and Notification emails are off, and the dashboard says so. To add them later, switch to an import deploy.

### Import deploy (uploads and email)

1. Finish the first steps for what you want:

   | You want | First steps | Deploy command |
   |---|---|---|
   | Uploads (images and videos) | Enable **R2 Object Storage**. It's free up to 10 GB, but Cloudflare asks for a payment method | `npx wrangler deploy --env r2` |
   | Uploads and Notification emails | Also onboard a domain to **Email Service** | `npx wrangler deploy --env r2andemail` |

2. In Cloudflare, open **Workers & Pages › Create › Import a repository**, choose your fork of this repository, and set the deploy command from the table.
   If you already used the button, set the deploy command under **Workers & Pages › fanout › Settings › Builds** instead, then run a new build.

Instagram and TikTok need a file in every post, so they need uploads. Fanout refuses uploads once stored Media reaches 1 GB (change it with `MEDIA_STORAGE_LIMIT_GB`), and deletes Media once it's published.

### After deploying

Open your Fanout's URL. Until it's set up, it shows a setup page listing what's missing. Add these under **Workers & Pages › fanout › Settings › Variables and Secrets**:

| Name | What it is |
|---|---|
| `ALLOWED_EMAILS` | Who may sign in, separated by commas |
| `ENCRYPTION_KEY` (**Type: Secret**) | At least 32 random characters. The setup page makes one for you. Keep it safe: changing it means reconnecting every Account |
| `AUTH_GITHUB_ID` and `AUTH_GITHUB_SECRET` (**Secret**), or `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` (**Secret**) | A GitHub or Google sign-in app. The setup page shows the steps and your callback URL |
| `EMAIL_FROM` | Only with `--env r2andemail`: the sender address, on your Email Service domain |

Then sign in, open **Connectors**, and follow each network's guide ([also here](docs/connectors/README.md)) to create its developer app and connect your accounts.

Something went wrong, or you're coming from v2? See [Troubleshooting](docs/troubleshooting.md).

## Features

- Schedule posts or send them now, with images and video, to several accounts on each network.
- Fanout keeps to each network's limits: it waits rather than go over, and tells you why.
- Failed posts retry three times, then show in the dashboard, and by email if you set it up.
- Only the email addresses you allow can sign in, with GitHub or Google.
- AI assistants such as Claude connect at `https://<your-fanout>/mcp` and ask you to approve them in the browser.
- The **Activity** page shows what you, and the AI assistants you approved, did in Fanout, kept for 90 days.
- Fanout checks its own configuration and says exactly which setting is wrong and how to fix it.

| Posts | Accounts | Connectors |
|---|---|---|
| ![The Posts page](docs/images/v2.0-posts.png) | ![The Accounts page](docs/images/v2.0-accounts.png) | ![The Connectors page](docs/images/v2.0-providers.png) |

## Configuration

All settings go under **Workers & Pages › fanout › Settings › Variables and Secrets**. Fanout checks them on every request. A problem that stops sign-in shows on the setup page; anything else shows in a banner in the dashboard. [Every setting, in detail](docs/configuration.md).

| Name | Required | What it is |
|---|---|---|
| `ALLOWED_EMAILS` | Yes | Who may sign in, separated by commas |
| `ENCRYPTION_KEY` | Yes | Protects saved logins; at least 32 random characters |
| `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET` | One pair, GitHub or Google | A GitHub OAuth App |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | One pair, GitHub or Google | A Google OAuth client (Web application) |
| `EMAIL_FROM` | For email | Sender address on a domain onboarded to Email Service |
| `NOTIFY_EMAILS` | No | Who gets Notification emails; without it, `ALLOWED_EMAILS` |
| `MEDIA_STORAGE_LIMIT_GB` | No (default 1) | How much Media Fanout stores, in GB |

## What's been tested

"Tested" means posted from a deployed Fanout to a real account. Everything else passes the automated tests (497, against fake versions of each network) but hasn't been tried for real.

- **Tested:** Facebook Pages, Facebook Business Pages, LinkedIn (personal), LinkedIn Pages, Threads, Instagram (Facebook Business), Bluesky, TikTok (private account, app under review); the Deploy button, sign-in with Google, Media upload and cleanup, login expiry warnings, the MCP server with Claude, Notification emails.
- **Not tested:** X (connecting works; posting hasn't been tried, because X charges for every post), Instagram (Instagram login).

## Develop

```sh
cp .dev.vars.example .dev.vars   # then fill it in
npm run dev                      # runs the Worker and dashboard on http://localhost:8787
npm run check                    # typecheck, tests, build and a dry-run deploy, as CI runs them
```

| Folder | What's in it |
|---|---|
| `worker/` | The Cloudflare Worker: API, scheduler, Connectors, MCP server |
| `web/` | The dashboard (React, Tailwind, Vite) |
| `shared/` | Types and constants both sides use |
| `migrations/` | Database migrations, applied by the Worker itself |
| `docs/connectors/` | Connector setup guides, generated by `npm run docs` |

Read [CODING_STANDARDS.md](CODING_STANDARDS.md) and [GLOSSARY.md](GLOSSARY.md) before changing code. Contributions are accepted under the same AGPL-3.0 license. Releases: **Actions › Promote to release** moves the `release` branch, which the project's own deployment builds from, to `main` or a tag.

## How it was built

Fanout was built by Claude Code (Opus 5.5). A human asked questions, made decisions and clicked through the networks' developer consoles. Claude wrote the spec, every line of code, the tests and the docs, and merged every pull request.

| Release | What it added | Wall time | Claude cost |
|---|---|---|---|
| [v0.1.0](docs/how-v1.0-was-built.md) | The whole app: 8 networks, dashboard, scheduler, MCP server | 17.5 h | $91.03 |
| [v1.1](docs/how-v1.1-was-built.md) | Security hardening: Activity log, configuration checks | 1 h 20 min | $18.56 |
| [v2.0](docs/how-v2.0-was-built.md) | First real deployment, Company Pages, Media limit | about 7.5 h | about $15–18 |
| [v3.0](docs/how-v3.0-was-built.md) | Provider → Connector, YouTube removed, Deploy button without R2 or email | 3 h 26 min | $16.05 |
| **Total** | 9 networks, 419 automated tests, no code written by a human | **about 29.5 h** | **about $141–144** |

## License

Copyright (c) 2026 [MyNewWish LLC](https://mynewwish.com). Licensed under the [GNU Affero General Public License v3.0 only](LICENSE).
