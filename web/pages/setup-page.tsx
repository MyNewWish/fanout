// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/** The public setup page: shown until sign-in works. It has no inputs (spec, user story 8). */
import type { SetupState } from "../../shared/api";
import { Footer } from "../components/footer";
import { Card, Code, CopyField, Logo, Pill } from "../components/ui";

/** Shows what is missing and how to create a sign-in app. */
export function SetupPage({ setup }: { setup: SetupState }) {
  const hasApp = setup.signInProviders.length > 0;
  return (
    <div className="flex min-h-screen flex-col">
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-14">
        <Logo />
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-4xl leading-tight font-bold">Almost there: set up sign-in</h1>
          <p className="text-muted text-base leading-relaxed">
            Your instance is deployed, but nobody can sign in yet. Nothing can be entered on this page: the keys go into Cloudflare, so a
            stranger who finds this address can't set it up for you.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Pill tone="ok">✓ Deployed</Pill>
          {setup.missingSecrets.length === 0 ? (
            <Pill tone="ok">✓ ALLOWED_EMAILS and ENCRYPTION_KEY set</Pill>
          ) : (
            setup.missingSecrets.map((name) => (
              <Pill key={name} tone="warn">
                {name} missing
              </Pill>
            ))
          )}
          <Pill tone={hasApp ? "ok" : "warn"}>{hasApp ? "✓ Sign-in app set" : "Sign-in app missing"}</Pill>
        </div>

        {setup.missingSecrets.length > 0 ? (
          <Card>
            <h2 className="font-display text-xl font-bold">First: the required secrets</h2>
            <p className="text-[15px] leading-relaxed">
              Run <Code>npm run setup</Code> again, or in the <a href="https://dash.cloudflare.com">Cloudflare dashboard</a> open{" "}
              <b>Workers &amp; Pages › fanout › Settings › Variables and Secrets</b> and add {setup.missingSecrets.map((n, i) => (
                <span key={n}>
                  {i > 0 ? " and " : ""}
                  <Code>{n}</Code>
                </span>
              ))}
              . <Code>ALLOWED_EMAILS</Code> lists who may sign in, separated by commas; <Code>ENCRYPTION_KEY</Code> is a long random string.
            </p>
          </Card>
        ) : null}

        <Card>
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="font-display text-xl font-bold">Option A · Sign in with GitHub</h2>
            <span className="text-muted text-[13px]">About 3 minutes</span>
          </div>
          <ol className="flex list-decimal flex-col gap-4 pl-5 text-[15px] leading-relaxed">
            <li>
              Open <a href="https://github.com/settings/developers">GitHub › Settings › Developer settings › OAuth Apps</a> and click{" "}
              <b>New OAuth App</b>.
            </li>
            <li>
              <div className="flex flex-col gap-2">
                <span>
                  Set <b>Homepage URL</b> to this instance's address and <b>Authorization callback URL</b> to:
                </span>
                <CopyField value={setup.callbackUrls.github} />
              </div>
            </li>
            <li>
              Click <b>Register application</b>, then <b>Generate a new client secret</b>.
            </li>
            <li>
              In the Cloudflare dashboard, under <b>Workers &amp; Pages › fanout › Settings › Variables and Secrets</b>, add two secrets:{" "}
              <Code>AUTH_GITHUB_ID</Code> (the Client ID) and <Code>AUTH_GITHUB_SECRET</Code> (the secret).
            </li>
            <li>Reload this page. It turns into the sign-in page.</li>
          </ol>
        </Card>

        <Card>
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="font-display text-xl font-bold">Option B · Sign in with Google</h2>
            <span className="text-muted text-[13px]">About 5 minutes</span>
          </div>
          <p className="text-[15px] leading-relaxed">
            In <a href="https://console.cloud.google.com/apis/credentials">Google Cloud › Credentials</a>, create an <b>OAuth client ID</b> of
            type <b>Web application</b> with this redirect URI, then add <Code>AUTH_GOOGLE_ID</Code> and <Code>AUTH_GOOGLE_SECRET</Code> the
            same way.
          </p>
          <CopyField value={setup.callbackUrls.google} />
        </Card>

        <p className="text-muted text-sm leading-relaxed">
          Only the addresses in <Code>ALLOWED_EMAILS</Code> can sign in, whichever option you pick. To change who can sign in, edit that
          secret on the same Cloudflare page.
        </p>
      </main>
      <Footer />
    </div>
  );
}
