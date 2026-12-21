# Instagram (Facebook Business): a second Instagram Connector for newer Meta apps

Status: ready-for-agent

## Problem Statement

A user creates a Meta app today, chooses the use case **Manage messaging & content on Instagram**, and follows Fanout's Instagram setup guide. The guide tells them to open **API setup with Instagram login**, but newer Meta apps no longer offer it: Meta's dashboard says "API setup with Instagram login is not available for newer apps" and offers **API setup with Unified login** (Facebook Login for Business) instead. That screen gives them a Meta app ID, a login configuration (`config_id`) and the permissions `instagram_basic` and `instagram_content_publish`.

The user has nowhere to put those in Fanout. If they paste the Meta app ID into the Instagram Connector, Instagram's login page shows "Sorry, this page isn't available", because the Instagram Connector only speaks Instagram's own login (`instagram.com/oauth/authorize`, Instagram app ID, `instagram_business_*` permissions, `graph.instagram.com`). Nothing in Fanout tells them their app is the wrong kind, so they can't connect Instagram at all.

## Solution

Two changes:

1. **The existing Instagram Connector says it is for older apps.** Its setup guide, its summary and its module comment state that it needs a Meta app that still offers **API setup with Instagram login**, which only older apps have, and point anyone with a newer app to the new Connector. Its behaviour, ID and existing Accounts don't change.

2. **A new Connector, "Instagram (Facebook Business)".** It connects an Instagram professional account through Facebook Login, the flow newer Meta apps use. The user fills in their Meta app ID and secret (and, optionally, the login configuration ID from **API setup with Unified login**), and signs in with Facebook. Fanout lists every Facebook Page they chose that has a linked Instagram professional account, and makes each of those Instagram accounts its own Account. Posting works like the existing Instagram Connector (a photo, a carousel of up to 20 files, or a Reel with an optional cover), only through `graph.facebook.com`.

This follows how Postiz solves the same problem: one Instagram integration for Instagram's own login ("standalone") and one through Facebook Business, which finds the Instagram account through its Page and posts through `graph.facebook.com`.

## User Stories

1. As a user with a newer Meta app, I want an Instagram Connector that works with **API setup with Unified login**, so that I can connect Instagram at all.
2. As a user, I want the Connectors page to show "Instagram (Facebook Business)" next to "Instagram", so that I can see there are two ways to connect Instagram.
3. As a user, I want each Instagram Connector's summary to say which kind of Meta app it is for, so that I pick the right one without trial and error.
4. As a user with an older Meta app, I want the Instagram guide to say it works only for apps that still offer **API setup with Instagram login**, so that I know my setup is still valid.
5. As a user with a newer Meta app reading the Instagram guide, I want it to send me to "Instagram (Facebook Business)", so that I don't paste my Meta app ID into the wrong form.
6. As a user, I want the new Connector's setup guide to walk me through the Meta dashboard steps for Unified login (the use case, **Customize**, the login configuration, the permissions, the redirect URL and the keys), so that I can set it up in one go.
7. As a user, I want the guide to show my own redirect URL (`/oauth/instagram_facebook/callback`) with a copy button, so that I paste exactly the URL Meta must match.
8. As a user, I want the guide to say my Instagram account must be a Business or Creator account linked to a Facebook Page, so that I fix that before I try to connect.
9. As a user, I want the guide to say the Page, and the Instagram account if it belongs to one, should be in the Business portfolio the app is connected to, so that the Page shows up in the login dialog.
10. As a user, I want to enter my Meta App ID and App secret in the Connector App form, so that Fanout signs in with my own Meta app.
11. As a user, I want the App ID field to say it is the Meta app ID (App settings › Basic), not an Instagram app ID, so that I don't mix up the two.
12. As a user, I want to optionally paste the login configuration ID from **API setup with Unified login**, so that Facebook uses the permissions I configured there.
13. As a user who leaves the configuration ID empty, I want Fanout to ask for the permissions itself, so that the Connector also works without a login configuration.
14. As a user, I want the App secret stored encrypted and never shown again, like every other Connector App secret.
15. As a user, I want "Connect account" to open Facebook's login dialog, so that I choose the Business portfolio, Pages and Instagram accounts Fanout may use.
16. As a user with several Pages that each have an Instagram account, I want one connect to add every one of those Instagram accounts as its own Account, so that I don't connect them one by one.
17. As a user, I want Pages without a linked Instagram account skipped quietly, so that I don't get empty or broken Accounts.
18. As a user whose login lists no Page with an Instagram account, I want a clear error that says what to check (a professional account, linked to a Page, chosen in the login dialog), so that I can fix it.
19. As a user, I want each new Account to show the Instagram username, name and profile picture, so that I recognise it in the Account list and the composer.
20. As a user, I want an Account I connected through one Instagram Connector to stay separate from one connected through the other, so that switching Connectors never breaks existing posts.
21. As a user, I want the connected login not to expire on a timer, so that I don't have to reconnect every 60 days.
22. As a user, I want a Notification asking me to reconnect when Meta revokes the login (password change, app removed, permission withdrawn), so that I know why posting stopped.
23. As a user, I want to post a single photo with a caption, so that my usual Instagram post works.
24. As a user, I want to post a carousel of up to 20 photos and videos, so that multi-image posts work.
25. As a user, I want to post a video as a Reel and optionally pick the second used as its cover, so that Reels work the same as with the older Connector.
26. As a user, I want Fanout to refuse a post with no media, captions over 2,200 characters, more than 20 files, or images outside 4:5 to 1.91:1, before it is scheduled, so that I fix it in the composer rather than see a failed Delivery.
27. As a user, I want Fanout to read the account's live publishing limit and wait instead of going over it, so that I never hit Instagram's daily cap by surprise.
28. As a user, I want a published Delivery to link to the post on Instagram, so that I can check it.
29. As a user, I want a Delivery that was interrupted mid-way (container still processing) to resume where it stopped, so that a slow video doesn't post twice or fail.
30. As a user, I want Instagram's own refusal message (for example, "The aspect ratio is not supported") shown on the failed Delivery, so that I know what to change.
31. As a user posting through the MCP server, I want `list_connectors` and `list_accounts` to show the new Connector and its Accounts, so that my AI client can post to them too.
32. As a user, I want the connector docs and README to list both Instagram Connectors and say which one to use, so that I choose correctly before deploying.
33. As a maintainer, I want both Instagram Connectors to share their content rules, post planning and publishing code, so that a fix to one reaches the other.
34. As a maintainer, I want the new Connector added with one module and one registry line, so that it follows how every other Connector is added.

## Implementation Decisions

**Comments on the existing Instagram Connector (no behaviour change)**
- The module comment, the guide summary and a guide note say it needs a Meta app that still offers **API setup with Instagram login** (older apps), and that newer apps, which offer only **API setup with Unified login**, use "Instagram (Facebook Business)".
- Its Connector ID (`instagram`), name, fields, scopes and Accounts stay as they are.

**Prefactor first: shared Instagram code**
- Before adding the new Connector, move what both Instagram Connectors share into one Meta-side Instagram module, in the same way Facebook Pages and Facebook Business Pages share their Page code:
  - the content rules (2,200 graphemes, needs media, up to 20 JPEG images of 8 MB, videos up to 15 minutes, mixed media allowed);
  - the options schema (Reel cover);
  - post planning (photo, Reel, carousel containers);
  - the aspect-ratio and count checks;
  - the daily posting rate limit and its source;
  - the publishing-limit read;
  - the container publish with its status field and permalink lookup.
- The publish and limit-read parts take the Graph API base (`graph.instagram.com` or `graph.facebook.com`) as their only difference.
- The existing Instagram contract suite and Worker-boundary tests must pass unchanged after the prefactor.

**New Connector: "Instagram (Facebook Business)"**
- **ID:** `instagram_facebook`. Its callback is `/oauth/instagram_facebook/callback`. Same icon as Instagram; the dashboard's Connector mark gets an entry for it.
- **Connector App fields:**
  - App ID: the Meta app ID, help "Under App settings › Basic; not the Instagram app ID.", pattern `^[0-9]{6,}$`.
  - App secret: secret.
  - Login configuration ID: optional, `^[0-9]{6,}$`, help "From API setup with Unified login. Empty: Fanout asks for the permissions itself."
- **Scopes:** `instagram_basic`, `instagram_content_publish`, `pages_show_list`, `pages_read_engagement`, `business_management`.
  - `pages_*` and `business_management` are what Meta needs to list Pages (including Business-portfolio Pages) and their linked Instagram accounts.
  - No comments, messages, insights or ads permissions: Fanout only publishes.
- **Authorize URL:** `https://www.facebook.com/{version}/dialog/oauth` with `client_id`, `redirect_uri`, `response_type=code` and `state`.
  - With a configuration ID: send `config_id` and no `scope`. Facebook Login for Business takes the permissions from the configuration and rejects a competing `scope`.
  - Without one: send `scope`, comma-separated.
  - No PKCE, like the Facebook Connectors.
- **Code exchange:** as in the Facebook Page code. Swap the code for a user login at `graph.facebook.com/{version}/oauth/access_token`, then for a long-lived one (`grant_type=fb_exchange_token`), falling back to the short login if the swap fails.
- **Finding Instagram accounts:**
  - Call `GET /me/accounts?fields=id,name,access_token,instagram_business_account{id,username,name,profile_picture_url}&limit=100` with the user login.
  - Each Page with an `instagram_business_account` and an `access_token` becomes one Account:
    - `platformUserId` is the Instagram account ID;
    - `username`, `displayName` and `avatarUrl` come from the Instagram account (display name falls back to the username);
    - tokens are the Page login, with no refresh and no expiry;
    - `meta` holds `{ pageId }` for diagnosis.
  - Pages without an Instagram account are skipped.
  - No Pages left gives a ConnectorError: "Facebook found no Page with a linked Instagram professional account. Make sure your Instagram account is a Business or Creator account linked to a Facebook Page, and that you chose that Page (and its Business portfolio) in the login dialog."
- **Token lifetime:** Page logins made from a long-lived user login don't expire, so the Connector has no token refresh. A revoked login surfaces through the existing Graph error mapping (code 190), which marks the Account for reconnect.
- **Publishing:** the shared container publish against `https://graph.facebook.com/{version}/{ig-id}`: `/media`, `/media_publish`, status from `status_code`, permalink from `?fields=permalink`, falling back to the profile URL.
- **Allowance:** the shared limit read against `graph.facebook.com/{version}/{ig-id}/content_publishing_limit`.
- **Setup guide** (generated into `docs/connectors/instagram_facebook.md` by `npm run docs`):
  1. Make the account professional and link it to a Facebook Page.
  2. Create a Meta app with the use case **Manage messaging & content on Instagram**, connected to the Business portfolio.
  3. **Use cases › Manage messaging & content on Instagram › Customize › API setup with Unified login**: create a login configuration with `instagram_basic` and `instagram_content_publish` (plus the Page permissions if the configuration offers them), and copy its ID.
  4. **Facebook Login for Business › Settings**: paste the callback URL into **Valid OAuth Redirect URIs** (copy button).
  5. Copy the App ID and App secret from **App settings › Basic**.
  6. When connecting, choose the Business portfolio, the Pages and their Instagram accounts.
  - Test-mode notes: Development mode works for people with a role on the app; a Live app needs App Review for the permissions.
- **Registry:** one line, placed right after Instagram so the two show together.
- **Docs:** regenerate the connector docs. The README Connector sentences (English and Chinese) and the "Not tested" list name both Instagram Connectors.

**No schema changes.** Connector IDs are free strings and Accounts are keyed by Connector, so no migration is needed.

## Testing Decisions

- A good test checks only what a user or Meta can see: the redirect URL Fanout sends, the requests it makes to Meta's API, the Accounts a connect creates, and a Delivery's outcome. It does not check internal helpers. Tests go through the two seams in CLAUDE.md only.
- **Connector contract suite** (seam 2):
  - The new Connector runs `describeConnectorContract`: connect, text post (a photo), image post (carousel), video post with an interrupted route, unauthorized and rejected responses.
  - Use a new fake, Instagram through Facebook, built on the shared fake container API at `graph.facebook.com`. It needs the Facebook code-exchange routes and a `/me/accounts` route that lists one Page with an Instagram account and one without.
  - Prior art: the Instagram and Facebook Business Pages suites and their fakes.
- **Connector-specific tests** next to the module:
  - Only Pages with an Instagram account become Accounts, carrying the Instagram ID, username and picture.
  - A login with no such Page gives the "no Page with a linked Instagram account" error.
  - Prior art: "Instagram specifics" in the Instagram tests.
- **Worker boundary** (seam 1), a new delivery test next to the Facebook and Instagram ones:
  - Without a configuration ID, the connect redirect goes to `facebook.com/.../dialog/oauth` and asks for exactly the five scopes.
  - With one, it sends `config_id` and no `scope`.
  - One connect with two linked Pages creates two Accounts, and a post to one of them publishes through `graph.facebook.com`.
  - Prior art: the Facebook and Instagram delivery tests.
- **Regression:** the existing Instagram suite passes unchanged after the prefactor and after the comment changes.
- `npm run check` passes.

## Out of Scope

- Removing, renaming or migrating the existing Instagram Connector or its Accounts.
- Moving Accounts between the two Instagram Connectors.
- Comments, direct messages, insights, Stories, collaborators, music and other Instagram features beyond publishing.
- Finding Pages through `/me/businesses` (`owned_pages`, `client_pages`) or `/me/assigned_instagram_accounts`. Start with `/me/accounts` and `business_management`, as Facebook Business Pages does. Add these only if real setups miss Pages.
- Paging past the first 100 Pages.
- A Page picker after login: every eligible Page from the login dialog is connected, as with the Facebook Connectors.
- System-user tokens and Business Integration tokens.

## Further Notes

- **Why a new Connector instead of a mode on Instagram:**
  - The two flows differ in the app ID they take, the login host, the permissions, the token lifetime and the API host.
  - A separate Connector keeps each guide simple and each Account's API host fixed by its Connector.
  - It matches the Facebook Pages and Facebook Business Pages split.
- **Not verified against real Meta from here.** The flow follows Meta's "Instagram API with Facebook Login" docs and Postiz's working Facebook Business Instagram integration. A few details come only from third-party write-ups:
  - whether a `config_id` login rejects `scope`;
  - whether Unified login needs the Page permissions in the configuration.
  - Check them on the first real connect, then add the Connector to the README's tested list.
- **References:**
  - Postiz: `libraries/nestjs-libraries/src/integrations/social/instagram.provider.ts` (Facebook Business) and `instagram.standalone.provider.ts` (Instagram login), in `gitroomhq/postiz-app`.
  - Meta: [Facebook Login for Business – Instagram API](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-facebook-login/business-login-for-instagram).
  - Meta: [Get started with Instagram API with Facebook Login](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-facebook-login/get-started).
