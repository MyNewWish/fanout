-- SPDX-License-Identifier: AGPL-3.0-only
-- Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

-- Emails that have approved an AI client. KV keeps approvals under a hash of the email, so without this
-- list the ones of an email that has left the Allowlist couldn't be found and revoked.
CREATE TABLE mcp_approvers (
  email TEXT PRIMARY KEY
);

-- Approvals from before this table: clients that were used, and approvals Activity still records.
INSERT INTO mcp_approvers (email)
SELECT email FROM mcp_client_usage
UNION
SELECT email FROM activity WHERE action = 'mcp_client_approve';
