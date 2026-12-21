# 01: Say the Instagram Connector is for older Meta apps

**What to build:** Newer Meta apps offer only **API setup with Unified login**, so a user with one of those apps can't connect through the Instagram Connector. If they paste their Meta app ID into it, Instagram shows "Sorry, this page isn't available". The Instagram Connector should say up front which apps it works for, so the user picks the right Connector before trying. Nothing else about it changes. See `.scratch/instagram-facebook/spec.md`.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] The Instagram Connector's guide summary says it needs a Meta app that still offers **API setup with Instagram login**, which only older apps have
- [ ] A guide note tells users whose app offers only **API setup with Unified login** to use "Instagram (Facebook Business)"
- [ ] The module comment says the same
- [ ] The Connector ID, name, Connector App fields, scopes and Accounts are unchanged, and the existing Instagram tests pass untouched
- [ ] Connector docs are regenerated with `npm run docs`
- [ ] `npm run check` passes
