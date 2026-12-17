# Spec: Check every configuration value and explain how to fix what's wrong

Status: ready-for-agent

## Problem Statement

I configure Fanout through Worker variables and secrets:
- `ALLOWED_EMAILS` and `ENCRYPTION_KEY`;
- `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`, `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`;
- `EMAIL_FROM` and `NOTIFY_EMAILS`;
- plus the bindings in `wrangler.jsonc`.

When a required value is **missing**, the setup page names it. When a value is **present but wrong**, Fanout either says nothing or fails in a way that points me at the wrong thing:

- **A broken Allowlist.** If I separate `ALLOWED_EMAILS` with `;` or new lines, the whole value becomes one "email". Nobody can sign in, and everyone is told *"That email isn't allowed"*.
- **A weak `ENCRYPTION_KEY`.** A value like `password` is accepted without a word, even though it protects every saved token and Provider App secret and signs Media links.
- **A changed `ENCRYPTION_KEY`.** This is the worst case. Every saved login and Provider App fails to decrypt. The dashboard says *"Something went wrong."*, Deliveries fail, and the log shows a bare `OperationError`. Nothing tells me the key changed, or that putting the old one back fixes it.
- **Half a sign-in pair.** If I set `AUTH_GITHUB_ID` but not `AUTH_GITHUB_SECRET`, the GitHub button silently disappears.
- **A wrong sign-in secret.** I'm told *"GitHub or Google didn't answer properly. Try again in a moment."*, so I retry instead of fixing the secret. The log drops the provider's own error code.
- **Half the email setup.** With `EMAIL_FROM` set but no `EMAIL` binding, or the reverse, Settings just says "Off" and lists every step. It doesn't say which part is missing.
- **Bad `NOTIFY_EMAILS`** entries aren't checked.
- **A missing binding** other than `DB` crashes with a generic 500.

The docs also tell me to make the key with `openssl rand -base64 32`. That doesn't exist on a plain Windows machine, and nothing helps someone using the Deploy to Cloudflare button make a strong key.

## Solution

Fanout checks all of its configuration on every request (the checks are cheap) and on every cron run. It reports each **configuration problem** in plain words. Each problem names the variable, says what's wrong and exactly how to fix it, and is either **blocking** or a **warning**.

- **Blocking problems:**
  - appear on the existing public setup page, which is all an instance shows until sign-in works;
  - stop sign-in, as missing values do today.
- **Warnings:**
  - appear as a banner in the dashboard, to signed-in users only;
  - leave Fanout running.
- **Every problem** is logged once per Worker isolate and on each cron run, with a fixed prefix, so it can be found in Workers Logs.
- **Failures at the moment of use get specific messages:**
  - a changed `ENCRYPTION_KEY` is detected and explained, and raises one Notification;
  - a sign-in app rejected by GitHub or Google names the variables to check.
- **Making a strong key is easy everywhere:**
  - `npm run generate-key` prints one;
  - the setup page offers a freshly generated key, made in the browser, to copy into the Cloudflare dashboard.
- **Every document and on-screen guide** that mentions configuration is updated to match.

## User Stories

### Setting up

1. As a new owner, I want the setup page to list every blocking problem with the variable's name and the fix, so that I can finish setup without reading code.
2. As a new owner who separated `ALLOWED_EMAILS` with `;` or new lines, I want to be told to use commas, so that I don't lock myself out.
3. As a new owner, I want each `ALLOWED_EMAILS` entry that isn't an email address named on the setup page, so that I can fix the typo.
4. As a new owner, I want an `ENCRYPTION_KEY` shorter than 32 characters to be blocking on a fresh instance, so that I never start with a weak key.
5. As a new owner using the Deploy to Cloudflare button, I want the setup page to show a freshly generated strong key with a Copy button, so that I don't need a terminal.
6. As a new owner with the repo cloned, I want `npm run generate-key` to print a strong key on any operating system, so that I don't need `openssl`.
7. As a new owner who set only `AUTH_GITHUB_ID` or only `AUTH_GITHUB_SECRET` (or the Google pair), I want to be told which half is missing, so that the sign-in button appears.
8. As a new owner, I want the setup page to keep showing the exact callback URLs next to any sign-in app problem, so that I can check the URL I registered.

### Signing in with a misconfigured sign-in app

9. As an owner whose sign-in secret is wrong, I want the sign-in page to say that GitHub (or Google) rejected Fanout's sign-in app and which variables to check, so that I stop retrying.
10. As an owner, I want the provider's own error code (for example `incorrect_client_credentials` or `redirect_uri_mismatch`) in the log, so that I can look it up.
11. As an owner who cancelled on GitHub's or Google's page, I still want to see "Sign-in was cancelled", so that a real cancel isn't reported as a misconfiguration.
12. As an owner, I want a genuine network failure to keep its "try again in a moment" message, so that only temporary problems tell me to retry.

### Running instance

13. As a signed-in user, I want a dashboard banner listing configuration warnings, so that I notice problems without opening the logs.
14. As a signed-in user, I want each warning to say what goes wrong if I ignore it, so that I can decide when to fix it.
15. As an owner of an existing instance with a weak `ENCRYPTION_KEY`, I want a warning rather than a lockout, so that I can choose when to rotate it. Rotating disconnects every Account.
16. As an owner, I want the weak-key warning to explain that changing the key means reconnecting each Account and re-saving each Provider App, so that I'm not surprised.
17. As an owner whose `ENCRYPTION_KEY` was changed by mistake, I want a clear blocking message saying the key no longer matches the saved data and that putting the old key back fixes it, so that I don't reconnect everything for nothing.
18. As an owner who changed the key on purpose, I want the same message to say how to start over with the new key, so that I can recover deliberately.
19. As an owner, I want one Notification when the key stops matching, so that I hear about it even if I'm not looking at the dashboard. If email alerts are on, it's emailed too.
20. As an owner, I want Deliveries that can't run because of the key to fail with that reason, not a generic error, so that the Post detail page explains them.
21. As an owner, I want an `EMAIL_FROM` without the `EMAIL` binding, or the binding without `EMAIL_FROM`, named as a warning that says which half is missing, so that I can finish turning email on.
22. As an owner, I want a malformed `EMAIL_FROM` or `NOTIFY_EMAILS` entry named as a warning, so that alerts aren't silently lost.
23. As an owner, I want a missing binding (`DB`, `MEDIA`, `OAUTH_KV`, `DELIVERY`, `ACCOUNT`, `ASSETS`) named in the log and on the setup page, so that a broken `wrangler.jsonc` is obvious.

### Logs

24. As an owner reading Workers Logs, I want each configuration problem logged with a fixed prefix and the variable's name, so that I can search for it.
25. As an owner, I want the same problem logged once per isolate and once per cron run, not on every request, so that the logs stay readable.
26. As an owner, I want secret values never to appear in any message or log, only their names and what's wrong, so that the checks can't leak them.

### Privacy

27. As an owner, I want warnings shown only to signed-in users, so that a stranger visiting my instance can't learn that its key is weak.
28. As an owner, I want the public setup page to show only blocking problems, and only while sign-in doesn't work, so that a working instance reveals nothing new.

### Documentation and guidance

29. As a new owner, I want the README's deploy section to say how to make a strong key (`npm run generate-key`, the key offered on the setup page, or `openssl rand -base64 32`), so that I pick a good one.
30. As a button user, I want the Deploy button's prompt for `ENCRYPTION_KEY` to point to the setup page's generated key and give the minimum length, so that I know what to type.
31. As a developer, I want `.dev.vars.example` to say to run `npm run generate-key`, so that local setup matches.
32. As an owner, I want the README to list every variable: whether it's required, its format, what happens when it's wrong, and where Fanout reports it, so that there's one reference.
33. As an owner, I want the README to say that `ALLOWED_EMAILS` and `NOTIFY_EMAILS` are separated by commas, so that the most common mistake is prevented.
34. As an owner, I want the setup page's and Settings page's explanations to use the same wording as the README, so that the guidance doesn't contradict itself.

### Developers

35. As a developer adding a new variable or binding, I want one place to declare its check, so that it can't go unchecked.
36. As a developer, I want a table-driven test of each bad value and its message, so that the guidance stays correct.

## Implementation Decisions

### Configuration check module

- One module turns the Worker's `Env` into a list of **configuration problems**. Each problem has:
  - `variable`: the name of the variable or binding;
  - `severity`: `blocking` or `warning`;
  - `message`: what's wrong, in plain words, never including a value;
  - `fix`: what to do.

  It's a pure function of `Env`, except for the key-match check below, which reads D1.
- **Checks:**
  - **`ALLOWED_EMAILS`:**
    - blocking if it's empty;
    - blocking if it contains `;` or a newline: "use commas";
    - blocking for each entry that isn't an email address. The format check is deliberately loose (something@something.something).
  - **`ENCRYPTION_KEY`:**
    - blocking if it's missing;
    - shorter than 32 characters: blocking when the instance has no saved Accounts or Provider Apps, a warning otherwise (user stories 4 and 15).
  - **Key match:** see below. A mismatch is blocking.
  - **Sign-in pairs:**
    - blocking if no complete pair exists;
    - a warning for each half-set pair when the other provider is complete, blocking when it isn't.
  - **Email:**
    - a warning for `EMAIL_FROM` without the `EMAIL` binding, or the reverse;
    - a warning if `EMAIL_FROM` isn't an email address;
    - a warning for each malformed `NOTIFY_EMAILS` entry.
  - **Bindings:** blocking for each missing required binding.
- The existing setup state's `missingSecrets` becomes a list of these problems. `isSignInConfigured` stays true only when there are no blocking problems.

### Detecting a changed `ENCRYPTION_KEY`

- On first use, Fanout stores a **key check** in the existing settings table: an HMAC of a fixed text under a dedicated purpose, using the current key. Instances upgraded from v0.1.0 store it the first time a saved Account or Provider App decrypts successfully.
- **On every check:**
  - a stored key check that doesn't match the current key is a blocking problem;
  - an upgraded instance with no key check yet, whose saved data fails to decrypt, is the same problem.
- The HMAC reveals nothing about the key. No new migration is needed, because the settings table already stores key-value pairs.
- **When decryption fails** in the Account or Provider App store, it raises a specific key-mismatch error, not the raw `OperationError`:
  - the API returns a clear error code;
  - a Delivery fails with that reason;
  - one Notification is raised, deduplicated until the key matches again.

### Sign-in errors

- The sign-in provider module reads GitHub's and Google's error fields:
  - GitHub's token endpoint answers 200 with an `error` field;
  - Google's answers with an error status and body.
- It reports a new error kind, `app_rejected`, separate from `failed`. The provider's error code is logged, never the secret.
- **Error codes in the callback query:**
  - `redirect_uri_mismatch` and similar map to `app_rejected`;
  - `access_denied` stays `denied`.
- The sign-in page gets an `app_rejected` message naming the provider and its two variables. `failed` keeps its "try again" message, for network and 5xx failures only.

### Where problems are shown

- **Public `/api/setup`:** blocking problems only, and only while sign-in isn't working (as today). A working instance's setup response doesn't list warnings.
- **Bootstrap:** signed-in users get all problems. The dashboard shows warnings in one dismissible-per-visit banner that links to the README section.
- **Logs:**
  - each problem is logged with the `fanout config:` prefix, once per isolate (remembered in module memory) and on every cron run;
  - with a missing `DB` the cron run stops early. On a key mismatch it skips only the steps that need decryption (re-arming Deliveries, token renewal); cleanup, the Media sweep and Notification emails still run, so the key-mismatch Notification is emailed.

### Generating a key

- `npm run generate-key` prints 32 random bytes as base64 using Node's crypto. It works on any OS without `openssl`. The existing setup script keeps generating its own key the same way.
- The setup page shows a generated key, made with the browser's crypto, whenever `ENCRYPTION_KEY` is missing or too short on a fresh instance. It comes with a Copy button and the path in the Cloudflare dashboard. The key is never sent to the Worker.

### Documentation and guidance to update

All of these are part of this work:

- **README "Deploy" section:**
  - how to make a strong key: the setup page's key, `npm run generate-key`, or `openssl rand -base64 32`;
  - the 32-character minimum;
  - that changing the key later means reconnecting Accounts and re-saving Provider Apps;
  - that email lists are comma-separated.
- **A new README "Configuration" reference table:** every variable and binding, whether it's required, its format, what happens when it's wrong, and where Fanout reports it (setup page, banner, log).
- **The Deploy button's prompt descriptions** (the `cloudflare.bindings` block in `package.json`): mention the setup page's generated key, `npm run generate-key` and the minimum length. Keep `openssl` only as an alternative.
- **`.dev.vars.example`:** say to run `npm run generate-key`, and that email lists are comma-separated.
- **The setup page and Settings page text:** use the same wording as the README for each variable.
- **`docs/how-it-was-built.md`:** mention the change only if it describes the configuration flow.
- **`GLOSSARY.md`:** add **Configuration problem** (blocking or warning).

## Testing Decisions

- Good tests set up an `Env` with one bad value, drive the Worker, and assert on what a person sees:
  - the `/api/setup` response;
  - the bootstrap's problems;
  - the sign-in redirect's error;
  - an API error code;
  - a Delivery's failure reason;
  - a Notification;
  - what was logged.

  They never test the check function's internals.
- **One seam: the Worker boundary**, with the existing doubles: fake env, in-memory D1, the fake network for GitHub and Google, and the cron handler.
- **Cases:**
  - A table of bad values, one row per check, asserting the variable's name, severity and that the message contains no part of the value.
  - A weak key is blocking on a fresh instance, and a warning once an Account exists.
  - **Key change:**
    - save a Provider App and an Account, then swap the key;
    - setup reports the mismatch as blocking;
    - the API returns the key-mismatch error;
    - a due Delivery fails with that reason;
    - exactly one Notification is raised;
    - restoring the key clears all of it.
  - **Sign-in:**
    - GitHub's `incorrect_client_credentials` and Google's `invalid_client` lead to `app_rejected`, and the provider's code is logged;
    - `access_denied` still leads to `denied`;
    - a network error still leads to `failed`.
  - **Privacy:** an unsigned visitor to a working instance with a weak key sees no warning in `/api/setup`. A signed-in user sees it in the bootstrap.
  - **Logging:** the same problem is logged once across several requests in one isolate, and again on a cron run.
  - `npm run generate-key` prints a value that decodes to 32 bytes. It's tested next to the existing setup script tests.
- **Prior art:**
  - the sign-in tests that configure env and the GitHub and Google fakes;
  - the email notifier tests for "off unless configured";
  - the token-refresh and retry tests that assert on Notifications and Delivery failures;
  - the setup script's library tests.
- The setup page, banner and README are checked by hand.

## Out of Scope

- Rotating `ENCRYPTION_KEY` automatically: re-encrypting saved data under a new key, or keeping several keys.
- Checking credentials against GitHub or Google before anyone signs in, for example with a test call at setup time.
- Checking that the callback URL registered in a sign-in app matches. Fanout can't see it until a sign-in fails.
- Checking Provider App values. The Provider setup wizard already validates them.
- Changing any variable from the dashboard. Values stay Worker secrets.
- A setup or health endpoint for monitoring tools.

## Further Notes

- This came out of a review of v0.1.0's configuration handling. The table in the Problem Statement is the current behaviour.
- Workers have no startup step. "Startup" here means "first request seen by an isolate", plus each cron run.
- Making a weak key blocking only on fresh instances avoids locking out existing deployments, where a new key would disconnect every Account. Their owners get the warning and choose when to rotate.
- The key check is the only stored value this adds. It lives in the existing settings table, so no migration is needed.
