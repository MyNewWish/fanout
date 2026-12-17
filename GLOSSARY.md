# Glossary

| Term | Meaning | Avoid |
|---|---|---|
| **Provider** | One social network integration: a module implementing the `Provider` interface. | platform, network (as an identifier), channel, integration |
| **Provider App** | The user's own developer app for a Provider (its client ID and secret). | app keys, credentials (alone) |
| **Account** | One connected social account. A Provider can have many. | profile, connection, channel |
| **Post** | What the user writes once, sent to one or more Accounts. | message, content (as a noun for the whole post) |
| **Delivery** | One Post going to one Account. | publication, job |
| **Step** | One unit of a Delivery's publishing work, run by one alarm. | task, tick |
| **Attempt** | One try at a Delivery, made of one or more Steps. The first attempt plus up to three automatic retries; each manual Retry is one attempt. | |
| **Budget** | How much more of an action (posts, uploads, quota units) an Account or the Provider App may use before its limit resets. | quota (except YouTube's own term) |
| **Media** | An uploaded image or video file. | asset, attachment |
| **Notification** | A message to the user about a final failure, a needed reconnect or an expiring login, shown in the dashboard and optionally emailed. | alert |
| **Allowlist** | The deploy-time list of email addresses that may sign in (`ALLOWED_EMAILS`). | whitelist |
| **Activity** | The signed-in user's own record of what they, and the AI clients they approved, did in Fanout: sign-ins and every change. Kept 90 days. | audit log, history (as identifiers) |
| **Activity entry** | One action in the Activity: who (email, and dashboard or a named AI client), what and to which target, from where, and whether it worked. | audit record, event |
| **Configuration problem** | A Worker variable, secret or binding that is missing or wrong, named with what to do about it. **Blocking** ones stop sign-in and show on the setup page; **warnings** show in a dashboard banner while Fanout keeps running. | config error, misconfiguration (as identifiers) |
