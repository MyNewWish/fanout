// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/** Writing a Post once for several Accounts (design: Composer). */
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import type { AccountSummary, ProviderSummary } from "../../shared/api";
import { countText } from "../../shared/count-text";
import { ApiRequestError, callApi } from "../api";
import { ProviderMark } from "../components/provider-mark";
import { buttonClass, Card, Notice } from "../components/ui";
import { useBootstrap } from "../session";

/** The new-post page. */
export function ComposerPage() {
  const { bootstrap } = useBootstrap();
  const navigate = useNavigate();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState<{ message: string; field: string | null } | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const { accounts, providers } = bootstrap;
  const providerOf = (account: AccountSummary) => providers.find((p) => p.id === account.providerId);
  const chosenProviders = providers.filter((p) => accounts.some((a) => selectedIds.includes(a.id) && a.providerId === p.id));
  const overLimit = chosenProviders.filter((p) => countText(text, p.content.charCount) > p.content.maxChars);

  function toggle(id: string) {
    setSelectedIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  }

  async function publish(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setIsBusy(true);
    try {
      const detail = await callApi("POST /api/posts", { body: { text, accountIds: selectedIds as AccountSummary["id"][], schedule: { kind: "now" } } });
      await navigate(`/posts/${detail.post.id}`);
    } catch (caught) {
      setError(caught instanceof ApiRequestError ? { message: caught.message, field: caught.field } : { message: "Fanout couldn't be reached. Try again.", field: null });
    } finally {
      setIsBusy(false);
    }
  }

  if (accounts.length === 0) {
    return (
      <div className="mx-auto flex max-w-[1160px] flex-col gap-6 px-6 pt-8 pb-14">
        <h1 className="font-display text-3xl font-bold">New post</h1>
        <Notice tone="info">
          Connect an account first. <Link to="/providers">Set up a provider</Link>, then come back to write your post.
        </Notice>
      </div>
    );
  }

  const blocker = selectedIds.length === 0 ? "Choose at least one account." : !text.trim() ? "Write something to post." : overLimit.length ? `Too long for ${overLimit.map((p) => p.name).join(" and ")}.` : null;
  return (
    <form onSubmit={(event) => void publish(event)} className="mx-auto flex max-w-[1160px] flex-wrap items-start gap-6 px-6 pt-8 pb-14">
      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-5">
        <h1 className="font-display text-3xl font-bold">New post</h1>
        <Card>
          <h2 id="post-to" className="font-display text-lg font-bold">
            Post to
          </h2>
          <div role="group" aria-labelledby="post-to" className="flex flex-wrap gap-2">
            {accounts.map((account) => {
              const isOn = selectedIds.includes(account.id);
              const provider = providerOf(account);
              const isBlocked = account.status === "needs_reconnect";
              return (
                <button
                  key={account.id}
                  type="button"
                  aria-pressed={isOn}
                  disabled={isBlocked}
                  title={isBlocked ? "Reconnect this account first" : undefined}
                  onClick={() => toggle(account.id)}
                  className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${isOn ? "bg-soft text-accent border-accent" : "bg-panel text-text border-line"}`}
                >
                  <ProviderMark providerId={account.providerId} name={provider?.name ?? account.providerId} size={22} />
                  {provider?.name ?? account.providerId} · {account.label}
                  {isOn ? " ✓" : ""}
                </button>
              );
            })}
          </div>
          {error?.field === "accountIds" ? <FieldError message={error.message} /> : null}
        </Card>
        <Card>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-lg font-bold">Text</h2>
            <span className="text-muted text-[13px]">One text for every account.</span>
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="sr-only">Post text</span>
            <textarea
              rows={6}
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-invalid={error?.field === "text" ? true : undefined}
              className="bg-bg border-line text-text min-h-32 w-full resize-y rounded-[10px] border p-3 text-[15px] leading-relaxed"
              placeholder="What do you want to share?"
            />
          </label>
          <TextCounters text={text} providers={chosenProviders} />
          {error?.field === "text" ? <FieldError message={error.message} /> : null}
        </Card>
      </div>
      <aside className="flex flex-[1_1_280px] flex-col gap-3">
        <Card>
          <h2 className="font-display text-lg font-bold">When</h2>
          <p className="text-muted m-0 text-sm">Now. Scheduling arrives in the next version.</p>
        </Card>
        <button type="submit" disabled={isBusy || blocker !== null} className={`${buttonClass("primary")} min-h-12 w-full`}>
          {isBusy ? "Publishing…" : selectedIds.length > 1 ? `Publish to ${selectedIds.length} accounts` : "Publish now"}
        </button>
        {blocker && !isBusy ? <p className="text-muted m-0 text-sm">{blocker}</p> : null}
        {error && error.field !== "text" && error.field !== "accountIds" ? (
          <Notice tone="bad" role="alert">
            {error.message}
          </Notice>
        ) : null}
      </aside>
    </form>
  );
}

function FieldError({ message }: { message: string }) {
  return (
    <p role="alert" className="text-bad m-0 text-sm">
      {message}
    </p>
  );
}

/** "Bluesky 118 / 300" for every chosen Provider, red when over. */
function TextCounters({ text, providers }: { text: string; providers: ProviderSummary[] }) {
  if (providers.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]" aria-live="polite">
      {providers.map((provider) => {
        const length = countText(text, provider.content.charCount);
        const isOver = length > provider.content.maxChars;
        return (
          <span key={provider.id} className={isOver ? "text-bad font-semibold" : "text-muted"}>
            {provider.name} {length.toLocaleString()} / {provider.content.maxChars.toLocaleString()}
          </span>
        );
      })}
    </div>
  );
}
