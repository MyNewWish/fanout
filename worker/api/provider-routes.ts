// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/** /api/providers: the Providers grid, the setup wizard and connecting Accounts. */
import { Hono } from "hono";
import type { ProviderDetail, ProviderSummary } from "../../shared/api";
import type { FieldValues } from "../../shared/provider-data";
import { countAccountsByProvider, saveConnectedAccounts, toAccountSummary } from "../accounts/account-store";
import type { Env } from "../env";
import type { AppEnv } from "../http/app-env";
import { createErrorResponse, createProviderErrorResponse } from "../http/errors";
import { readJsonObject, validateFieldValues } from "../http/field-values";
import { ProviderError, toOptionsJsonSchema, type AnyProvider } from "../provider";
import { findProvider, PROVIDERS } from "../providers/registry";

/** A Provider in the grid. */
function toProviderSummary(provider: AnyProvider, accountCount: number): ProviderSummary {
  return {
    id: provider.id,
    name: provider.name,
    icon: provider.icon,
    summary: provider.guide.summary,
    // Provider Apps arrive with the first Provider that needs one (ticket 13).
    isAppConfigured: provider.appFields.length === 0,
    accountCount,
    content: provider.content,
    setupUrl: `/providers/${provider.id}`,
  };
}

/** Every Provider with its Account count. */
export async function listProviderSummaries(env: Env): Promise<ProviderSummary[]> {
  const counts = await countAccountsByProvider(env.DB);
  return PROVIDERS.map((provider) => toProviderSummary(provider, counts.get(provider.id) ?? 0));
}

/** The /api/providers routes; signed in. */
export const providerRoutes = new Hono<AppEnv>();

providerRoutes.get("/", async (c) => c.json(await listProviderSummaries(c.env)));

providerRoutes.get("/:providerId", async (c) => {
  const provider = findProvider(c.req.param("providerId"));
  if (!provider) return createErrorResponse("not_found", "No such Provider.");
  const accountCount = (await countAccountsByProvider(c.env.DB)).get(provider.id) ?? 0;
  const detail: ProviderDetail = {
    ...toProviderSummary(provider, accountCount),
    guide: provider.guide,
    appFields: provider.appFields,
    appValues: {},
    savedSecretKeys: [],
    connectKind: provider.connect.kind,
    credentialFields: provider.connect.kind === "credentials" ? provider.connect.fields : [],
    callbackUrl: provider.connect.kind === "oauth" ? `${new URL(c.req.url).origin}/oauth/${provider.id}/callback` : null,
    rateLimits: provider.rateLimits,
    optionsSchema: toOptionsJsonSchema(provider),
  };
  return c.json(detail);
});

providerRoutes.post("/:providerId/connect", async (c) => {
  const provider = findProvider(c.req.param("providerId"));
  if (!provider) return createErrorResponse("not_found", "No such Provider.");
  if (provider.connect.kind !== "credentials") return createErrorResponse("provider_app_missing", `Set up the ${provider.name} app first.`);
  const body = await readJsonObject(c.req.raw);
  const values = (body?.values ?? {}) as FieldValues;
  const problem = validateFieldValues(provider.connect.fields, values, "values");
  if (problem) return createErrorResponse("validation", problem.message, problem.field);

  let connected;
  try {
    connected = await provider.connect.verifyCredentials({ values, fetch });
  } catch (error) {
    if (!(error instanceof ProviderError)) throw error;
    return createProviderErrorResponse(error);
  }
  const accounts = await saveConnectedAccounts(c.env, provider.id, connected, null);
  const now = Date.now();
  return c.json({ accounts: await Promise.all(accounts.map((a) => toAccountSummary(c.env.DB, a, now))) });
});
