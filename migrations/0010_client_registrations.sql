-- SPDX-License-Identifier: AGPL-3.0-only
-- Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

-- How many AI clients registered each UTC day, for the daily limits on that public endpoint. Kept two days.
-- counter is 'instance' for all of them together, or an HMAC of one address, never the address itself.
CREATE TABLE client_registrations (
  day_starts_at INTEGER NOT NULL,
  counter TEXT NOT NULL,
  registration_count INTEGER NOT NULL,
  PRIMARY KEY (day_starts_at, counter)
);
