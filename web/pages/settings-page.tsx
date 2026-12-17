// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/** Settings. Time zone, email and MCP clients arrive with tickets 07, 20 and 21. */
import { useState } from "react";
import { callApi } from "../api";
import { buttonClass, Card, PageTitle } from "../components/ui";
import { useBootstrap } from "../session";

/** The Settings page. */
export function SettingsPage() {
  const { bootstrap } = useBootstrap();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const signOut = async () => {
    setIsSigningOut(true);
    await callApi("POST /api/session/sign-out").catch(() => null);
    window.location.assign("/sign-in");
  };
  return (
    <div className="mx-auto flex w-full max-w-[820px] flex-col gap-5 px-6 pt-8 pb-14">
      <PageTitle title="Settings" />
      <Card>
        <h2 className="font-display text-lg font-bold">You</h2>
        <div className="flex flex-wrap items-center gap-3.5">
          <span className="flex-[1_1_260px] text-sm">
            Signed in as <b>{bootstrap.user.email}</b>
          </span>
          <button type="button" className={buttonClass()} onClick={() => void signOut()} disabled={isSigningOut}>
            Sign out
          </button>
        </div>
      </Card>
    </div>
  );
}
