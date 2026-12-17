// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/** /api/budgets: whether Posts would fit their Accounts' Budgets, so the composer can warn first. */
import { Hono } from "hono";
import type { AccountId, BudgetCheck } from "../../shared/domain";
import { findAccount } from "../accounts/account-store";
import { findEarliestFit, readBudgetStatuses } from "../budgets/budget-store";
import type { AppEnv } from "../http/app-env";
import { createErrorResponse } from "../http/errors";
import { readJsonObject } from "../http/field-values";
import { findProvider } from "../providers/registry";

/** Mounted at /api/budgets, signed in. */
export const budgetRoutes = new Hono<AppEnv>();

budgetRoutes.post("/check", async (c) => {
  const body = await readJsonObject(c.req.raw);
  const accountIds = Array.isArray(body?.accountIds) ? [...new Set(body.accountIds.filter((id): id is string => typeof id === "string"))] : null;
  const at = typeof body?.at === "number" && Number.isFinite(body.at) ? Math.max(body.at, Date.now()) : null;
  if (!accountIds || accountIds.length > 50) return createErrorResponse("validation", "Send up to 50 accountIds.", "accountIds");
  if (at === null) return createErrorResponse("validation", "Send the time to check as milliseconds.", "at");
  const checks: BudgetCheck[] = [];
  for (const accountId of accountIds as AccountId[]) {
    const account = await findAccount(c.env.DB, accountId);
    const provider = account ? findProvider(account.providerId) : null;
    if (!account || !provider) return createErrorResponse("not_found", "One of those accounts no longer exists.", "accountIds");
    const fit = await findEarliestFit(c.env.DB, provider, accountId, { post: 1 }, at);
    checks.push({ accountId, at, isWithinBudget: fit.earliestAt <= at, earliestAt: fit.earliestAt, statuses: await readBudgetStatuses(c.env.DB, provider, accountId, at) });
  }
  return c.json(checks);
});
