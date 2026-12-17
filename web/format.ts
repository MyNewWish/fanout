// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/** Dates and times in the user's time zone, the way the design writes them. */

function readDayKey(ms: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(ms);
}

/** "09:14" */
export function formatTime(ms: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" }).format(ms);
}

/** "Today, 09:14", "Yesterday, 18:02", or "Sat 19 Dec, 08:00". */
export function formatWhen(ms: number, timeZone: string, now = Date.now()): string {
  const day = readDayKey(ms, timeZone);
  if (day === readDayKey(now, timeZone)) return `Today, ${formatTime(ms, timeZone)}`;
  if (day === readDayKey(now - 86_400_000, timeZone)) return `Yesterday, ${formatTime(ms, timeZone)}`;
  const date = new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short", day: "numeric", month: "short" }).format(ms).replace(",", "");
  return `${date}, ${formatTime(ms, timeZone)}`;
}

/** The first line of a post, cut to `maxLength` with an ellipsis. */
export function summarizeText(text: string, maxLength = 44): string {
  const firstLine = text.split("\n")[0] ?? "";
  return firstLine.length > maxLength ? `${firstLine.slice(0, maxLength).trimEnd()}…` : firstLine;
}
