# 02: "Facebook Business Pages" Provider: Pages owned by a Business portfolio

**What to build:** Meta can't post to personal Facebook profiles, so on Facebook "person versus company" means Pages a person owns directly versus Pages owned by a Business portfolio (Meta Business Suite). Today a single Facebook Provider asks everyone for `business_management`, because Meta leaves Business-portfolio Pages out of `/me/accounts` without it. Split it in two:
- **"Facebook Pages"** (existing Provider ID, existing Accounts keep working): asks only for `pages_show_list`, `pages_manage_posts`, `pages_read_engagement`. It's for Pages you own yourself.
- **"Facebook Business Pages"** (new Provider): adds `business_management`, with a setup guide written for a Business portfolio.

Approach:
- Start with a prefactor that changes no behaviour, so the existing Facebook contract suite still passes: the Facebook Provider is built from shared Page code (connect, Page listing, publish, limits), set up with its ID, name, scopes and guide.
- Then add the second Provider from that same shared code.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [x] Prefactor lands first with no behaviour change: the existing Facebook contract suite and Worker-boundary tests pass unchanged
- [x] "Facebook Pages" asks for the three `pages_*` scopes only (decision: `business_management` moves to the new Provider. Accounts already connected keep posting, because Page logins don't depend on it). Its "found no Pages" error says Business-portfolio Pages are connected through "Facebook Business Pages"
- [x] New Provider "Facebook Business Pages" with its own Provider App fields (App ID, App secret; the same Meta app may be reused) and the scopes `pages_show_list`, `pages_manage_posts`, `pages_read_engagement`, `business_management`
- [x] Connecting lists only the Pages that belong to a Business portfolio (the Page's `business` field), so a Page you own yourself isn't connected under both Providers. Each becomes an Account; posting works as for Facebook Pages (text, link, images, video)
- [x] Setup guide for Business Pages covers:
  - adding `business_management` to the app's use case;
  - choosing the Business portfolio and its Pages in the login dialog;
  - that Development mode needs no review for people with a role on the app, but a Live app needs Meta's App Review for `business_management`;
  - the redirect URL (`/oauth/<new provider id>/callback`) and copying the keys
- [x] The current Facebook guide step that lists `business_management` moves to the Business Pages guide
- [x] Both Providers run the Provider contract suite. A Worker-boundary test checks that each connect redirect asks for exactly its own scopes
- [x] Provider docs are regenerated with `npm run docs`, and the README provider list names both Facebook Providers
- [x] `npm run check` passes
