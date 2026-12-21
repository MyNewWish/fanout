# 02: Prefactor: share the Instagram code

**What to build:** Move the parts of the Instagram Connector that a second Instagram Connector will reuse into one shared Meta-side Instagram module. This works like the shared Page code behind Facebook Pages and Facebook Business Pages. Users see no change. This ticket makes the new Connector (ticket 03) a small addition. See `.scratch/instagram-facebook/spec.md`.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] The shared module holds:
  - the content rules (2,200 graphemes, needs media, up to 20 files, JPEG images up to 8 MB, videos up to 15 minutes, mixed media allowed);
  - the Reel cover option;
  - post planning (photo, Reel, carousel);
  - the aspect-ratio and file-count checks;
  - the daily posting limit and its source;
  - the publishing-limit read;
  - the container publish, with its status field and permalink lookup
- [ ] The Graph API base (`graph.instagram.com` or `graph.facebook.com`) is the only setting the publish and limit-read parts take
- [ ] The Instagram Connector is built on the shared module and behaves exactly as before: its Connector contract suite and the Instagram Worker-boundary tests pass without changes
- [ ] `npm run check` passes
