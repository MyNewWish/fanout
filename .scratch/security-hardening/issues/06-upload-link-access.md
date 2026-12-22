# 06: Refuse upload links once access is gone

Spec: `../spec.md` (section "Upload links"; user stories 28 to 32).

**What to build:** after the signature and expiry pass, the upload route checks that the link's email is still allowed and then that its client still has an approval from that email. Links that name no client skip the second check. Every refusal uses the existing invalid-or-expired message.

**Blocked by:** none

**Status:** done

- [x] A link is refused after its email leaves the Allowlist, and after its client is revoked
- [x] A refused upload stores no file and no Media row, and records no Activity entry
- [x] The refusal reads the same as for an expired link
- [x] A forged or expired link makes no KV call
- [x] An approved client's link still works, once
- [x] Each regression test is seen to fail on the old code first; `npm run check` passes
