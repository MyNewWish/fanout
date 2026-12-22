# 04: Limit AI client registration per day

Spec: `../spec.md` (section "Registration limit"; user stories 6 to 16).

**What to build:** a migration (next number, plus its line in the migration list) for the daily counters; a check in the Worker's entry, before the OAuth provider library, allowing 10 registration requests per address and 100 per instance each UTC day; addresses stored only as an HMAC, with IPv6 grouped by /64; a 429 OAuth error with `Retry-After` and the library's cross-origin headers; one log line a day when the instance limit is first reached; counters older than two days deleted by the cron. The configuration and troubleshooting docs cover the limit, and Cloudflare's own protections for floods of requests.

**Blocked by:** none

**Status:** done

- [x] The 11th request from one address is refused with 429, `Retry-After` and an OAuth error body; another address can still register
- [x] The 101st request to the instance is refused, whichever address it comes from
- [x] A refused request writes nothing to D1 or KV (requests that arrive together and only then pass the limit still raise the D1 count, never KV)
- [x] Two IPv6 addresses in one /64 share a limit; two in different /64s don't
- [x] A request without Cloudflare's address header counts only against the instance limit
- [x] Registration works again on the next UTC day
- [x] While over the limit, an approved client still renews its token, and a client with a metadata document can still be approved
- [x] No readable address is stored; without `ENCRYPTION_KEY`, registration is refused
- [x] The cron deletes old counters; the migration applies from empty and on top of the previous schema
- [x] Each regression test is seen to fail on the old code first; `npm run check` passes
