<!-- Generated from the Connector's guide data by `npm run docs`. Edit the Connector module, not this file. -->

# Set up Instagram (Facebook Business)

For newer Meta apps (API setup with Unified login): posts to an Instagram professional account linked to a Facebook Page, in your Business portfolio if the Page is in one; free. About 20 minutes.

In your Fanout, open **Connectors**, then **Instagram (Facebook Business)**: the wizard shows these steps with your own URLs filled in.

## Steps

### 1. Make the account professional and link a Page

In the Instagram app, switch to a **Business** or **Creator** account under **Settings › Account type and tools**, then link it to a Facebook Page. Fanout finds the Instagram account through its Page. If the Page belongs to a Business portfolio, keep the Instagram account in the same portfolio.

### 2. Create a Meta app for Instagram

In **Meta for Developers › My Apps › Create app**, choose the use case **Manage messaging & content on Instagram** and connect it to your Business portfolio. Name it **Fanout**.

[Open Meta for Developers](https://developers.facebook.com/apps/creation/)

### 3. Create a login configuration

Under **Use cases › Manage messaging & content on Instagram › Customize**, open **API setup with Unified login** and create a login configuration with **instagram_basic** and **instagram_content_publish**, plus **pages_show_list**, **pages_read_engagement** and **business_management** if it offers them. Copy its **configuration ID** into the form below.

### 4. Add the redirect URL

Under **Facebook Login for Business › Settings**, paste this into **Valid OAuth Redirect URIs** and save.

Copy:

```
https://<your-fanout>/oauth/instagram_facebook/callback
```

### 5. Copy the app keys

Under **App settings › Basic**, copy the **App ID** and **App secret** into the form below. This is the Meta app ID, not an Instagram app ID.

### 6. Choose the Pages when you connect

Facebook's login dialog asks which Business portfolios, Pages and Instagram accounts Fanout may use. Choose the Pages whose Instagram accounts you want to post to. Each Instagram account becomes its own Account.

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

- While the app is in Development mode, it needs no App Review: it works for people with a role on the app, so add yourself (and anyone else who connects) under **App roles**.
- A Live app needs Meta's App Review for these permissions before people without a role on the app can connect.
- If an Instagram account is missing, check it is a Business or Creator account linked to a Page, then connect again and choose that Page.
- If your Meta app still offers API setup with Instagram login (older apps), the Instagram Connector works too, with no Facebook Page needed.

[Instagram (Facebook Business) API documentation](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login)
