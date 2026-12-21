# 04: Login configuration ID (Unified login)

**What to build:** Under **API setup with Unified login**, Meta gives the user a login configuration with its own ID, and that configuration sets the permissions. The user can paste this ID into "Instagram (Facebook Business)". Facebook then signs them in with that configuration instead of the permission list Fanout sends. See `.scratch/instagram-facebook/spec.md`.

**Blocked by:** 03 ("Instagram (Facebook Business)": connect and post)

**Status:** ready-for-agent

- [ ] A new optional Connector App field, "Login configuration ID": digits only, with help text saying it comes from **API setup with Unified login** and that leaving it empty makes Fanout ask for the permissions itself
- [ ] With the field filled in, the connect redirect sends `config_id` and no `scope`
- [ ] With the field empty, the redirect is the same as in ticket 03 (the five scopes, no `config_id`)
- [ ] Worker-boundary test covers both cases
- [ ] `npm run check` passes
