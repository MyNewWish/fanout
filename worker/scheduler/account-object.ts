// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

import type { Env } from "../env";

/**
 * One object per Account; serialises token refreshes. Declared now so the binding and its Durable
 * Object migration exist from the first deploy; refreshing arrives with ticket 12.
 */
export class AccountObject implements DurableObject {
  constructor(
    readonly state: DurableObjectState,
    readonly env: Env,
  ) {}

  async fetch(): Promise<Response> {
    return new Response(null, { status: 501 });
  }
}
