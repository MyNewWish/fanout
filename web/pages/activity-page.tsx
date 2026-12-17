// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

import { useEffect, useState } from "react";
import { Link } from "react-router";
import type { ActivityEntry, Bootstrap } from "../../shared/api";
import { callApi, useApi } from "../api";
import { buttonClass, Card, Notice, PageTitle, Pill } from "../components/ui";
import { formatWhen } from "../format";
import { useBootstrap } from "../session";

const SIGN_IN_PROVIDER_NAMES: Record<string, string> = { github: "GitHub", google: "Google" };

/** Counts a list in a detail field, e.g. "3 accounts". */
function countOf(value: unknown, unit: string): string {
  const count = Array.isArray(value) ? value.length : 0;
  return `${count} ${unit}${count === 1 ? "" : "s"}`;
}

/** A plain sentence for an entry, e.g. "Scheduled a Post for 3 accounts". */
function describeEntry(entry: ActivityEntry): string {
  const detail = entry.detail ?? {};
  const label = entry.targetLabel ? ` ${entry.targetLabel}` : "";
  const via = typeof detail.signInProvider === "string" ? (SIGN_IN_PROVIDER_NAMES[detail.signInProvider] ?? detail.signInProvider) : "";
  switch (entry.action) {
    case "sign_in":
      return `Signed in with ${via}`;
    case "sign_in_refused":
      return `Refused a sign-in with ${via}: the email wasn't verified`;
    case "sign_out":
      return "Signed out";
    case "post_create": {
      const accounts = countOf(detail.accountIds, "account");
      if (detail.mode === "draft") return `Saved a draft Post for ${accounts}`;
      if (detail.mode === "now") return `Published a Post to ${accounts}`;
      return `Scheduled a Post for ${accounts}`;
    }
    case "post_update":
      return "Edited a Post";
    case "post_delete":
      return "Deleted a Post";
    case "post_retry":
      return "Retried a Delivery";
    case "post_duplicate":
      return "Duplicated a Post";
    case "account_connect":
      return `Connected Account${label}`;
    case "account_update":
      return `Renamed Account${label}`;
    case "account_remove":
      return `Removed Account${label}`;
    case "provider_app_save":
      return `Saved the${label} Provider App`;
    case "provider_app_remove":
      return `Removed the${label} Provider App`;
    case "settings_update":
      return Array.isArray(detail.settings) ? `Changed settings: ${detail.settings.join(", ")}` : "Changed settings";
    case "media_upload":
      return "Uploaded Media";
    case "mcp_client_approve":
      return `Approved AI client${label}`;
    case "mcp_client_deny":
      return `Denied AI client${label}`;
    case "mcp_client_revoke":
      return `Revoked AI client${label}`;
  }
}

/** Where the entry's target can be opened, while it still exists. */
function findTargetPath(entry: ActivityEntry, bootstrap: Bootstrap): string | null {
  if (!entry.targetId) return null;
  switch (entry.targetKind) {
    case "post":
      return entry.action === "post_delete" ? null : `/posts/${entry.targetId}`;
    case "account":
      return bootstrap.accounts.some((a) => a.id === entry.targetId) ? "/accounts" : null;
    case "provider_app":
      return `/providers/${entry.targetId}`;
    default:
      return null;
  }
}

/** The first 60 characters are enough to tell a laptop from a phone; the full text is in the tooltip. */
function shortenUserAgent(userAgent: string): string {
  return userAgent.length > 60 ? `${userAgent.slice(0, 60)}…` : userAgent;
}

/** The signed-in user's own Activity, newest first. */
export function ActivityPage() {
  const { bootstrap } = useBootstrap();
  const first = useApi("GET /api/activity", {});
  const [older, setOlder] = useState<ActivityEntry[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);

  useEffect(() => {
    setOlder([]);
    setNextCursor(first.data?.nextCursor ?? null);
  }, [first.data]);

  async function loadOlder() {
    if (!nextCursor) return;
    setIsLoadingOlder(true);
    try {
      const page = await callApi("GET /api/activity", { query: { cursor: nextCursor } });
      setOlder((items) => [...items, ...page.items]);
      setNextCursor(page.nextCursor);
      setLoadError(null);
    } catch {
      setLoadError("Older entries couldn't be loaded. Try again.");
    } finally {
      setIsLoadingOlder(false);
    }
  }

  const items = [...(first.data?.items ?? []), ...older];
  const timezone = bootstrap.settings.timezone;

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-6 px-6 pt-8 pb-14">
      <PageTitle title="Activity" lead="What you, and the AI clients you approved, did in Fanout. Only you can see your entries. They're kept for 90 days." />
      {first.error || loadError ? (
        <Notice tone="bad" role="alert">
          {first.error?.message ?? loadError}
        </Notice>
      ) : null}
      <Card>
        {first.data && items.length === 0 ? <p className="text-muted m-0 text-sm">Nothing has been recorded yet. Entries are kept for 90 days.</p> : null}
        {items.map((entry) => {
          const path = findTargetPath(entry, bootstrap);
          const isFlagged = entry.outcome === "failed" || entry.action === "sign_in_refused";
          return (
            <div key={entry.id} className="border-line flex flex-wrap items-start gap-x-4 gap-y-2 border-t py-3.5 first:border-t-0 first:pt-0">
              <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <b className="font-semibold">{describeEntry(entry)}</b>
                  {isFlagged ? <Pill tone="bad">{entry.action === "sign_in_refused" ? "Refused" : "Failed"}</Pill> : null}
                </div>
                {entry.outcome === "failed" && entry.failure && entry.action !== "sign_in_refused" ? <span className="text-bad text-sm">{entry.failure}</span> : null}
                <span className="text-muted text-[13px]">
                  {formatWhen(entry.at, timezone)} · {entry.via === "mcp" ? (entry.clientName ?? "AI client") : "Dashboard"}
                  {entry.ip ? ` · ${entry.ip}` : ""}
                  {entry.country ? ` (${entry.country})` : ""}
                </span>
                {entry.userAgent ? (
                  <span className="text-muted text-[13px]" title={entry.userAgent}>
                    {shortenUserAgent(entry.userAgent)}
                  </span>
                ) : null}
              </div>
              {path ? (
                <Link to={path} className={buttonClass()}>
                  Open
                </Link>
              ) : null}
            </div>
          );
        })}
        {nextCursor ? (
          <div>
            <button type="button" className={buttonClass()} disabled={isLoadingOlder} onClick={() => void loadOlder()}>
              Load older
            </button>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
