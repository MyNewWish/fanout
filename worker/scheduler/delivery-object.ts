// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

import type { Env } from "../env";

/**
 * One object per Delivery; its alarm is the schedule. Declared now so the binding and its Durable
 * Object migration exist from the first deploy; publishing arrives with tickets 06 and 07.
 */
export class DeliveryObject implements DurableObject {
  constructor(
    readonly state: DurableObjectState,
    readonly env: Env,
  ) {}

  async fetch(): Promise<Response> {
    return new Response(null, { status: 501 });
  }
}
