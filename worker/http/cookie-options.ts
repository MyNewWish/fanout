// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/** Attributes every cookie Fanout sets uses: this origin only, over HTTPS, out of reach of scripts. Clearing one needs the same ones. */
export const COOKIE_OPTIONS = {
  // The __Host- prefix, which pins the cookie to this origin.
  prefix: "host",
  path: "/",
  httpOnly: true,
  secure: true,
  // Not Strict: a sign-in comes back as a navigation from GitHub's or Google's site.
  sameSite: "Lax",
} as const;
