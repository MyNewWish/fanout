# Troubleshooting

## A deploy fails

- **`Please enable R2 through the Cloudflare Dashboard`**: the deploy command has `--env r2` or `--env r2andemail`, but R2 isn't enabled. Enable **R2 Object Storage**, or deploy without `--env` for a text-only Fanout.
- **`The KV Namespace "fanout-oauth-kv" already exists`**: a first deploy failed after creating the namespace but before uploading the Worker, so the retry can't tell the namespace is its own. Delete `fanout-oauth-kv` under **Storage & Databases › KV** (it's empty, because the Worker never ran), then retry. Don't put its ID into `wrangler.jsonc`. After one successful deploy this can't happen again.
- **`The database … could not be found [code: 7404]`**: the D1 database was deleted, but the Worker is still bound to it, and wrangler looks it up before creating a new one. Remove the Worker's `DB` binding under **Workers & Pages › fanout › Settings › Bindings**, then run a new build.

## Uploads or email stay off

- **Uploads are off although R2 is enabled**: the deploy command has no `--env r2`. Set it under **Workers & Pages › fanout › Settings › Builds** (see [Import deploy](../README.md#import-deploy-uploads-and-email)), then run a new build.
- **Email is off**: email needs the deploy command `npx wrangler deploy --env r2andemail` and the `EMAIL_FROM` secret. The banner says which of the two is missing. **Settings › Notification emails** can send a test email.

## A change doesn't show up

Only a **new build** runs `wrangler deploy`, which applies `wrangler.jsonc` and creates missing resources: push a commit, or **Retry build** in the Worker's **Builds** tab. Redeploying an earlier version from the **Deployments** tab keeps that version's code and bindings.

The database upgrades itself: on the first request after a deploy (and on each cron run), the Worker applies the migrations it hasn't applied yet, each exactly once. Later deploys keep the database, the KV namespace, the R2 bucket, the Durable Objects and your secrets.

## Coming from v2.x

v3.0 renamed Providers to Connectors and removed YouTube. It can't upgrade a v2 database, and says so on every request until the database is replaced:

1. Delete the D1 database `fanout` (**Storage & Databases › D1**).
2. Remove the Worker's `DB` binding (**Workers & Pages › fanout › Settings › Bindings**). Without this, the next build fails with 7404.
3. Run a new build. It creates a new, empty database.
4. Sign in and connect your Accounts again.

See [the decision](adr/0001-connector-name-and-fresh-deployment.md).

## Sign-in fails

The sign-in page says when GitHub or Google rejected the sign-in app, and names the two variables to check. Workers Logs has the provider's own error code, such as `incorrect_client_credentials` (wrong secret) or `redirect_uri_mismatch` (the callback URL in the app doesn't match the one on the setup page).

## Someone's email was removed from `ALLOWED_EMAILS`

- **At once**: their browser and the AI clients they approved are refused on the next request. Only an upload link an AI client already has still works, until it expires.
- **Within about 15 minutes**: the cron ends their sessions and revokes those AI clients for good, so adding the email back needs a new sign-in and new approvals. If the email is added back before the cron runs, both keep working.
- **What stays**: their Posts, the Accounts they connected, and their Activity for its usual 90 days.
- **Upgrading**: AI clients approved before this clean-up existed are covered if they were ever used, or if **Activity** still shows their approval. One that was neither can't be found once its email is removed: it stays refused, but would work again if the email were added back. Revoke it under **Settings** before removing the email.
- **When nothing is removed**: while `ALLOWED_EMAILS` is missing or has a configuration problem, the clean-up is skipped, so a typing mistake doesn't disconnect anyone. A valid list that leaves someone out does remove them.

## An AI client can't register

- **"Too many AI clients registered with this Fanout today"** (status 429): anyone can reach the registration address, because MCP clients register before you sign in, so Fanout accepts 10 registrations a day from one address and 100 a day in all. This keeps a stranger from using up the 1,000 KV writes a day of Cloudflare's Free plan. The count starts again at midnight UTC.
- **What keeps working**: clients you already approved, and clients that identify themselves by a metadata document instead of registering.
- **Who is registering**: Workers Logs has one line on a day when the limit of 100 is reached. Fanout stores no readable addresses, only a keyed hash for up to about two days.
- **A flood of requests**: refused requests write nothing, but they still count as Worker requests and database reads, which have daily limits of their own on the Free plan. If your Fanout is on your own domain, a Cloudflare [rate limiting rule](https://developers.cloudflare.com/waf/rate-limiting-rules/) for `/oauth/register` stops them before they reach the Worker.

## `ENCRYPTION_KEY` changed

If saved logins can't be read any more, `ENCRYPTION_KEY` changed. Putting the previous key back fixes everything. Otherwise, keep the new key and reconnect each Account and save each Connector App again.

## Check a deployment

`npm run smoke -- https://<your-fanout>` checks the dashboard, the sign-in wall and the MCP server. With `FANOUT_SESSION` (your session cookie, `name=value`) it also authorises an MCP client and revokes it again. With `BLUESKY_HANDLE` and `BLUESKY_APP_PASSWORD` for a test account, it also publishes one post.
