<!-- Generated from the Connector's guide data by `npm run docs`. Edit the Connector module, not this file. -->

# Set up Instagram (Facebook Business)

For newer Meta apps (API setup with Unified login): posts to an Instagram professional account linked to a Facebook Page; free. About 20 minutes.

In your Fanout, open **Connectors**, then **Instagram (Facebook Business)**: the wizard shows these steps with your own URLs filled in.

## Steps

### 1. Make the account professional and link a Page

In the Instagram app, switch to a **Business** or **Creator** account under **Settings › Account type and tools**, then link it to a Facebook Page. Fanout finds the Instagram account through its Page.

### 2. Add the redirect URL

In your Meta app, under **Facebook Login for Business › Settings**, paste this into **Valid OAuth Redirect URIs** and save.

Copy:

```
https://<your-fanout>/oauth/instagram_facebook/callback
```

### 3. Copy the app keys

Under **App settings › Basic**, copy the **App ID** and **App secret** into the form below.

## Connector App fields

| Field | Notes |
| --- | --- |
| App ID | The Meta app ID, under App settings › Basic; not the Instagram app ID. |
| App secret | Secret: stored encrypted, never shown again. |
| Login configuration ID | Optional. From API setup with Unified login. Empty: Fanout asks for the permissions itself. |

## Limits

- Up to 2,200 characters a post.
- Up to 20 images, 8.4 MB each.
- One video, up to 15 minutes.
- 100 posts a day per account.
- Fanout waits rather than go over, and tells you why.

## Good to know

- While the app is in Development mode, it works for people with a role on the app, so add yourself under **App roles**.

[Instagram (Facebook Business) API documentation](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login)
