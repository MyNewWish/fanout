// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

import { Route, Routes } from "react-router";
import { Footer } from "./components/footer";

/** The dashboard's routes. Sign-in and the screens from the approved design arrive from ticket 04 on. */
export function App() {
  return (
    <Routes>
      <Route path="*" element={<DeployedPage />} />
    </Routes>
  );
}

/** Shown until sign-in exists: proves the deploy serves the app. */
function DeployedPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-4 px-6">
        <div className="flex items-center gap-2.5">
          <img src="/favicon.svg" alt="" width={28} height={28} />
          <span className="font-display text-xl font-bold">Fanout</span>
        </div>
        <h1 className="font-display text-3xl font-bold">Fanout is deployed</h1>
        <p className="text-muted leading-relaxed">
          This instance is running on your Cloudflare account. Sign-in and the dashboard arrive in the next
          version.
        </p>
      </main>
      <Footer />
    </div>
  );
}
