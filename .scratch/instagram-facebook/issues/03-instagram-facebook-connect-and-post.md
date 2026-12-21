# 03: "Instagram (Facebook Business)": connect and post

**What to build:** A new Connector, "Instagram (Facebook Business)" (ID `instagram_facebook`), for Meta apps that sign in with Facebook Login. Here is what the user does and sees:
- They enter their Meta App ID and App secret.
- They click Connect account and sign in through Facebook's login dialog.
- Every Facebook Page they chose that has a linked Instagram professional account becomes its own Account.
- They post a photo, a carousel or a Reel to those Accounts, the same way as with the Instagram Connector.

See `.scratch/instagram-facebook/spec.md`.

**Blocked by:** 02 (Prefactor: share the Instagram code)

**Status:** ready-for-agent

- [x] The new Connector is listed in the registry right after Instagram, uses the Instagram icon, and has a Connector mark in the dashboard
- [x] Connector App fields:
  - **App ID:** the Meta app ID, with help text that says it is under App settings › Basic and is not the Instagram app ID; pattern: digits
  - **App secret:** stored as a secret
- [x] Connecting goes to the Facebook login dialog (`facebook.com/{version}/dialog/oauth`) with `client_id`, `redirect_uri`, `response_type=code`, `state` and exactly these scopes: `instagram_basic`, `instagram_content_publish`, `pages_show_list`, `pages_read_engagement`, `business_management`
- [x] The code is exchanged for a user login and then for a long-lived one, falling back to the short login if the exchange fails. This matches the Facebook Page code
- [x] Pages come from `/me/accounts` with their `instagram_business_account` (id, username, name, profile picture). Each Page with an Instagram account and a Page login becomes one Account:
  - the Instagram account ID is its platform user ID;
  - its username, name and picture are shown, and the name falls back to the username;
  - its tokens are the Page login, with no expiry and no refresh;
  - its `meta` holds `pageId`
- [x] Pages without a linked Instagram account are skipped. When none is left, connecting fails with: "Facebook found no Page with a linked Instagram professional account. Make sure your Instagram account is a Business or Creator account linked to a Facebook Page, and that you chose that Page (and its Business portfolio) in the login dialog."
- [x] Posting (photo, carousel, Reel with cover) and the live publishing-limit read go through the shared Instagram code against `graph.facebook.com/{version}/{instagram id}`
- [x] A revoked login (Graph code 190) marks the Account for reconnect, through the existing error mapping
- [x] A first setup guide covers making the account professional and linking a Page, the redirect URL (`/oauth/instagram_facebook/callback`, copyable) and the keys. The full Unified login guide comes in ticket 05
- [x] A new test double fakes Instagram through Facebook: the shared fake container API at `graph.facebook.com`, plus the Facebook code-exchange routes and `/me/accounts` with one Page that has an Instagram account and one that doesn't
- [x] The new Connector passes the Connector contract suite: connect, text (photo), image (carousel) and video posts, interrupted video, unauthorized and rejected
- [x] Connector tests: only Pages with an Instagram account become Accounts, and the "no Page" error is shown when there are none
- [x] Worker-boundary test:
  - the connect redirect goes to the Facebook dialog with exactly the five scopes;
  - one connect with two linked Pages creates two Accounts;
  - a post to one of them publishes through `graph.facebook.com`
- [x] `npm run check` passes
