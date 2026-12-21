# 05: Guide and docs for both Instagram Connectors

**What to build:** A user setting up Instagram reads the docs or the in-app wizard and can tell which Instagram Connector fits their Meta app. They can then finish the Unified login setup for "Instagram (Facebook Business)" in one pass. See `.scratch/instagram-facebook/spec.md`.

**Blocked by:** 01 (Say the Instagram Connector is for older Meta apps), 04 (Login configuration ID)

**Status:** ready-for-agent

- [ ] The "Instagram (Facebook Business)" guide has these steps:
  1. Make the account Business or Creator and link it to a Facebook Page.
  2. Create a Meta app with the use case **Manage messaging & content on Instagram**, connected to the Business portfolio.
  3. Under **Use cases › Manage messaging & content on Instagram › Customize › API setup with Unified login**, create a login configuration with `instagram_basic` and `instagram_content_publish` (and the Page permissions if offered), and copy its ID.
  4. Under **Facebook Login for Business › Settings**, paste the callback URL into **Valid OAuth Redirect URIs**.
  5. Copy the App ID and App secret from **App settings › Basic**.
  6. When connecting, choose the Business portfolio, the Pages and their Instagram accounts.
- [ ] Its notes say that Development mode works for people with a role on the app, and that a Live app needs App Review for the permissions
- [ ] Its summary says it is for newer Meta apps (Unified login), and it names the Page and Business-portfolio prerequisites
- [ ] Connector docs are regenerated with `npm run docs`, and the connector docs index lists both Instagram Connectors
- [ ] README.md and README.zh-CN.md:
  - the list of networks names both Instagram Connectors;
  - "Instagram (Facebook Business)" is on the "Not tested" list
- [ ] `npm run check` passes
