# 03: Explain a rejected sign-in app

Spec: `../spec.md` (section "Sign-in errors").

**What to build:** read GitHub's and Google's error fields and the callback's `error` parameter; a new `app_rejected` sign-in error naming the provider's two variables; log the provider's error code (never a secret). `access_denied` stays `denied`; network and 5xx failures stay `failed`.

**Blocked by:** none

**Status:** ready-for-agent

- [ ] GitHub `incorrect_client_credentials` and Google `invalid_client` lead to `app_rejected`, with the code logged
- [ ] `redirect_uri_mismatch` in the callback leads to `app_rejected`
- [ ] `access_denied` leads to `denied`; a network error leads to `failed`
