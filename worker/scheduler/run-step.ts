// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

import type { AnyProvider, StepContext, StepInput, StepResult } from "../provider";
import { ProviderError } from "../provider";

/**
 * Runs one publish Step and always returns a StepResult: a thrown ProviderError keeps its traits, and
 * any other thrown error counts as retryable (the Provider interface's rule).
 */
export async function runStep(provider: AnyProvider, ctx: StepContext, input: StepInput<unknown>): Promise<StepResult> {
  try {
    return await provider.publish(ctx, input as StepInput<never>);
  } catch (error) {
    if (error instanceof ProviderError) {
      return {
        kind: "error",
        message: error.message,
        isRetryable: error.isRetryable,
        needsReconnect: error.needsReconnect,
        retryAfterMs: error.retryAfterMs,
        spent: {},
      };
    }
    const message = error instanceof Error ? error.message : String(error);
    return { kind: "error", message: `${provider.name} failed: ${message}`, isRetryable: true, needsReconnect: false, retryAfterMs: null, spent: {} };
  }
}
