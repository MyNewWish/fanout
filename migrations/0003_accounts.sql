-- SPDX-License-Identifier: AGPL-3.0-only
-- Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

-- The user's developer app for each Connector; values encrypted (they include secrets).
CREATE TABLE connector_apps (
  connector_id TEXT PRIMARY KEY,
  values_encrypted TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Connected social accounts. tokens_encrypted holds the login; meta holds non-secret Connector data.
CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  connector_id TEXT NOT NULL,
  platform_user_id TEXT NOT NULL,
  label TEXT NOT NULL,
  username TEXT,
  display_name TEXT,
  avatar_url TEXT,
  status TEXT NOT NULL,
  reconnect_at INTEGER,
  tokens_encrypted TEXT NOT NULL,
  token_expires_at INTEGER,
  meta TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (connector_id, platform_user_id)
);
