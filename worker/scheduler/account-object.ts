// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

import { DurableObject } from "cloudflare:workers";
import type { Env } from "../env";

/**
 * One object per Account; serialises token refreshes. Declared now so the binding and its Durable
 * Object migration exist from the first deploy; refreshing arrives with ticket 12.
 */
export class AccountObject extends DurableObject<Env> {}
