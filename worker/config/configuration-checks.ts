// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * Configuration checks: the one place every Worker variable, secret and binding is checked. Each
 * check turns the Env into configuration problems; a message names the variable and never its value.
 */
import type { ConfigurationProblem } from "../../shared/api";
import type { Env } from "../env";
import { checkKeyMatch } from "./key-check";

/** A key shorter than this is weak (32 random bytes encode to 44 base64 characters). */
export const MIN_ENCRYPTION_KEY_LENGTH = 32;

/** Bindings the Worker can't run without, as named in wrangler.jsonc. */
const REQUIRED_BINDINGS = ["DB", "MEDIA", "OAUTH_KV", "DELIVERY", "ACCOUNT", "ASSETS"] as const;

/** Where secrets are set in the Cloudflare dashboard. */
const SECRETS_PAGE = "In the Cloudflare dashboard, open Workers & Pages › fanout › Settings › Variables and Secrets";

/** Deliberately loose: something@something.something. */
const EMAIL_PATTERN = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

/** One check: the problems it finds, if any. */
type ConfigurationCheck = (env: Env) => ConfigurationProblem[] | Promise<ConfigurationProblem[]>;

function blocking(variable: string, message: string, fix: string): ConfigurationProblem {
  return { variable, severity: "blocking", message, fix };
}

function warning(variable: string, message: string, fix: string): ConfigurationProblem {
  return { variable, severity: "warning", message, fix };
}

/** Problems with a comma-separated email list: wrong separators, or entries that aren't addresses (named by position). */
function checkEmailList(variable: string, text: string, make: typeof blocking): ConfigurationProblem[] {
  if (/[;\n\r]/.test(text)) {
    return [make(variable, `${variable} is separated by semicolons or new lines, so it reads as one address.`, `${SECRETS_PAGE} and separate the addresses in ${variable} with commas.`)];
  }
  const entries = text.split(",").map((entry) => entry.trim());
  return entries.flatMap((entry, index) =>
    entry && !EMAIL_PATTERN.test(entry)
      ? [make(variable, `Entry ${index + 1} of ${variable} isn't an email address.`, `${SECRETS_PAGE} and correct entry ${index + 1} of ${variable}.`)]
      : [],
  );
}

const checkAllowlist: ConfigurationCheck = (env) => {
  if (!env.ALLOWED_EMAILS?.trim()) {
    return [blocking("ALLOWED_EMAILS", "ALLOWED_EMAILS isn't set, so nobody can sign in.", `${SECRETS_PAGE} and add ALLOWED_EMAILS: the addresses that may sign in, separated by commas.`)];
  }
  return checkEmailList("ALLOWED_EMAILS", env.ALLOWED_EMAILS, blocking);
};

/** Whether anything is already encrypted with the key, so changing it would disconnect Accounts. */
async function hasEncryptedData(env: Env): Promise<boolean> {
  if (!env.DB) return false;
  const row = await env.DB.prepare("SELECT (SELECT COUNT(*) FROM accounts) + (SELECT COUNT(*) FROM provider_apps) AS count").first<{ count: number }>();
  return (row?.count ?? 0) > 0;
}

const checkEncryptionKey: ConfigurationCheck = async (env) => {
  const makeKey = "Make one with `npm run generate-key` or use the key offered on the setup page";
  if (!env.ENCRYPTION_KEY) {
    return [blocking("ENCRYPTION_KEY", "ENCRYPTION_KEY isn't set. It protects saved logins and Provider App secrets.", `${makeKey}, then ${SECRETS_PAGE} and add it as the secret ENCRYPTION_KEY.`)];
  }
  if (env.ENCRYPTION_KEY.length >= MIN_ENCRYPTION_KEY_LENGTH) return [];
  const message = `ENCRYPTION_KEY is shorter than ${MIN_ENCRYPTION_KEY_LENGTH} characters, so it's easy to guess.`;
  if (!(await hasEncryptedData(env))) return [blocking("ENCRYPTION_KEY", message, `${makeKey}, then ${SECRETS_PAGE} and replace ENCRYPTION_KEY.`)];
  return [
    warning(
      "ENCRYPTION_KEY",
      `${message} It protects every saved login and Provider App secret.`,
      `${makeKey} and replace ENCRYPTION_KEY when you're ready. Changing it means reconnecting each Account and saving each Provider App again.`,
    ),
  ];
};

const SIGN_IN_PAIRS = [
  { name: "GitHub", id: "AUTH_GITHUB_ID", secret: "AUTH_GITHUB_SECRET" },
  { name: "Google", id: "AUTH_GOOGLE_ID", secret: "AUTH_GOOGLE_SECRET" },
] as const;

const checkSignInApps: ConfigurationCheck = (env) => {
  const isSet = (name: (typeof SIGN_IN_PAIRS)[number]["id" | "secret"]) => Boolean(env[name]);
  const hasCompletePair = SIGN_IN_PAIRS.some((pair) => isSet(pair.id) && isSet(pair.secret));
  const halfSet = SIGN_IN_PAIRS.filter((pair) => isSet(pair.id) !== isSet(pair.secret));
  if (!hasCompletePair && halfSet.length === 0) {
    return [
      blocking(
        "AUTH_GITHUB_* or AUTH_GOOGLE_*",
        "No sign-in app is set, so nobody can sign in.",
        `Create a GitHub or Google sign-in app as shown on the setup page, then ${SECRETS_PAGE} and add AUTH_GITHUB_ID and AUTH_GITHUB_SECRET, or AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET.`,
      ),
    ];
  }
  const make = hasCompletePair ? warning : blocking;
  return halfSet.map((pair) => {
    const [present, missing] = isSet(pair.id) ? [pair.id, pair.secret] : [pair.secret, pair.id];
    return make(missing, `${present} is set but ${missing} isn't, so the ${pair.name} sign-in button is hidden.`, `${SECRETS_PAGE} and add ${missing} from your ${pair.name} sign-in app, or remove ${present}.`);
  });
};

const checkEmail: ConfigurationCheck = (env) => {
  const problems: ConfigurationProblem[] = [];
  if (env.EMAIL_FROM && !env.EMAIL) {
    problems.push(warning("EMAIL", "EMAIL_FROM is set but the EMAIL binding isn't, so email alerts are off.", 'Add `"send_email": [{ "name": "EMAIL" }]` to wrangler.jsonc and deploy again, or remove EMAIL_FROM.'));
  }
  if (env.EMAIL && !env.EMAIL_FROM) {
    problems.push(warning("EMAIL_FROM", "The EMAIL binding is set but EMAIL_FROM isn't, so email alerts are off.", `${SECRETS_PAGE} and add EMAIL_FROM: a sender address on a domain onboarded to Email Service.`));
  }
  if (env.EMAIL_FROM && !EMAIL_PATTERN.test(env.EMAIL_FROM.trim())) {
    problems.push(warning("EMAIL_FROM", "EMAIL_FROM isn't an email address, so email alerts can't be sent.", `${SECRETS_PAGE} and correct EMAIL_FROM.`));
  }
  if (env.NOTIFY_EMAILS) problems.push(...checkEmailList("NOTIFY_EMAILS", env.NOTIFY_EMAILS, warning));
  return problems;
};

const checkBindings: ConfigurationCheck = (env) =>
  REQUIRED_BINDINGS.filter((name) => !env[name]).map((name) =>
    blocking(name, `The ${name} binding is missing, so Fanout can't run.`, `Restore the ${name} binding in wrangler.jsonc as in the repository's copy, and deploy again.`),
  );

/** Every check, in the order problems are listed. Add a check here for each new variable or binding. */
const CONFIGURATION_CHECKS: ConfigurationCheck[] = [checkBindings, checkAllowlist, checkEncryptionKey, checkKeyMatch, checkSignInApps, checkEmail];

/** Every configuration problem with this Env. */
export async function checkConfiguration(env: Env): Promise<ConfigurationProblem[]> {
  return (await Promise.all(CONFIGURATION_CHECKS.map((check) => check(env)))).flat();
}

/** Problems already logged by this isolate, so each one is logged once. */
const loggedProblems = new Set<string>();

/** Logs each problem with the `fanout config:` prefix. Without `isEveryRun`, only problems this isolate hasn't logged yet. */
export function logConfigurationProblems(problems: ConfigurationProblem[], { isEveryRun = false } = {}): void {
  for (const problem of problems) {
    const key = `${problem.variable}\n${problem.message}`;
    if (!isEveryRun && loggedProblems.has(key)) continue;
    loggedProblems.add(key);
    const log = problem.severity === "blocking" ? console.error : console.warn;
    log(`fanout config: ${problem.severity} ${problem.variable}: ${problem.message} ${problem.fix}`);
  }
}

/** Checks the configuration and logs what this isolate hasn't logged yet. */
export async function readConfigurationProblems(env: Env): Promise<ConfigurationProblem[]> {
  const problems = await checkConfiguration(env);
  logConfigurationProblems(problems);
  return problems;
}
