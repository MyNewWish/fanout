// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/** A new random id with a readable prefix, e.g. `acc_3f9c…`. */
export function createId<T extends string>(prefix: "acc" | "post" | "del" | "med" | "ntf" | "evt"): T {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}` as T;
}
