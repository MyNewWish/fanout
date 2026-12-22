# Configuration

Fanout is configured with Worker variables and secrets, set after the first deploy under **Workers & Pages › fanout › Settings › Variables and Secrets**, and with the bindings in `wrangler.jsonc`. Choose **Type: Secret** for `ENCRYPTION_KEY`, `AUTH_GITHUB_SECRET` and `AUTH_GOOGLE_SECRET`; the others can be **Text**. Deploys keep both kinds. Fanout checks all of them on every request and every cron run. Each **configuration problem** names the variable, says what's wrong and how to fix it, and is either:

- **blocking**: shown on the public setup page, which is all your Fanout shows until it's fixed, and nobody can sign in; or
- **a warning**: shown in a banner in the dashboard, to signed-in users only, while Fanout keeps running.

Every problem is also logged in Workers Logs, prefixed with `fanout config:`, once per Worker instance and on each cron run. Messages and logs name variables, never their values.

| Name | Required | Format | When it's wrong | Where Fanout reports it |
|---|---|---|---|---|
| `ALLOWED_EMAILS` | Yes, set after the first deploy | Email addresses separated by commas | Empty or only commas, separated by `;` or new lines, or an entry that isn't an email address: blocking, because nobody could sign in | Setup page, log |
| `ENCRYPTION_KEY` | Yes, set after the first deploy | At least 32 random characters, from the setup page, `npm run generate-key` or `openssl rand -base64 32` | Missing: blocking. Too short: blocking on a fresh instance, a warning once Accounts or Connector Apps are saved (changing it means reconnecting them) | Setup page or banner, log |
| `ENCRYPTION_KEY` (changed) | | The key the saved data was encrypted with | Saved logins and Connector App secrets can't be read: blocking. Deliveries fail with that reason and one Notification is raised. Put the previous key back to fix it, or start over as the message explains | Setup page, Notification, Post detail, log |
| `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET` | One complete pair, GitHub or Google | The Client ID and a client secret of a GitHub OAuth App | No complete pair: blocking. Only one half set: blocking if Google isn't set up, otherwise a warning (the GitHub button is hidden). Rejected by GitHub (wrong secret or callback URL): the sign-in page says so and names both variables | Setup page or banner, sign-in page, log |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | One complete pair, GitHub or Google | The client ID and secret of a Google OAuth client of type Web application | As for GitHub | Setup page or banner, sign-in page, log |
| `EMAIL` binding | No, for Notification emails | Added by deploying with `--env r2andemail` | Set without `EMAIL_FROM`, or the reverse: a warning, and Notification emails are off | Banner, log |
| `EMAIL_FROM` | No, for Notification emails | A sender address on a domain onboarded to Cloudflare Email Service | Not an email address, or set without the `EMAIL` binding: a warning | Banner, log |
| `NOTIFY_EMAILS` | No | Email addresses separated by commas; without it, Notification emails go to `ALLOWED_EMAILS` | Separated by `;` or new lines, or an entry that isn't an email address: a warning | Banner, log |
| `MEDIA_STORAGE_LIMIT_GB` | No (default 1) | How much stored Media Fanout accepts, in GB, such as `5`. Uploads that would pass it are refused before anything is stored; **Settings › Media storage** shows usage. Raise it once you've tried Fanout out | Not a positive number: a warning, and the default applies. Above R2's free 10 GB: a warning, because R2 bills for storage past its free tier | Banner, log |
| `MEDIA` binding | No, for uploads | Added by deploying with `--env r2` or `--env r2andemail` | Missing: a warning, and uploads are off | Banner, Settings, log |
| `DB`, `OAUTH_KV`, `DELIVERY`, `ACCOUNT`, `ASSETS` bindings | Yes | As in the repository's `wrangler.jsonc` | Missing: blocking | Setup page, log |

When the sign-in app is rejected, the log also has GitHub's or Google's own error code; see [Troubleshooting](troubleshooting.md#sign-in-fails).

**Removing an email** from `ALLOWED_EMAILS` blocks that person at once, and the cron then revokes their AI clients. See [Troubleshooting](troubleshooting.md#someones-email-was-removed-from-allowed_emails).

**AI client registration** has fixed daily limits, with nothing to configure: 10 a day from one address and 100 a day in all, counted per UTC day. See [Troubleshooting](troubleshooting.md#an-ai-client-cant-register).

`ENCRYPTION_KEY`: the setup page offers a key made in your browser, with a **Copy** button. `npm run generate-key` (any OS) or `openssl rand -base64 32` make one too.
