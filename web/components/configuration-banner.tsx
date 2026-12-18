// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/** The dashboard banner listing configuration warnings, for signed-in users only. */
import { useState } from "react";
import type { ConfigurationProblem } from "../../shared/api";
import { SOURCE_REPO_URL } from "./footer";
import { Code, Notice } from "./ui";

/** Where this browser remembers which set of warnings was dismissed. */
const DISMISSED_KEY = "fanout.dismissedConfigurationWarnings";

/** Reads localStorage, which throws when the browser blocks storage. */
function readDismissed(): string | null {
  try {
    return localStorage.getItem(DISMISSED_KEY);
  } catch {
    return null;
  }
}

/**
 * Lists warnings until dismissed. This browser remembers the dismissal for exactly these warnings,
 * so the banner comes back only when a warning is added or changes.
 */
export function ConfigurationBanner({ problems }: { problems: ConfigurationProblem[] }) {
  const warnings = problems.filter((problem) => problem.severity === "warning");
  const signature = warnings.map((problem) => `${problem.code}:${problem.variable}`).sort().join("|");
  const [dismissed, setDismissed] = useState(readDismissed);
  if (dismissed === signature || warnings.length === 0) return null;
  const dismiss = () => {
    setDismissed(signature);
    try {
      localStorage.setItem(DISMISSED_KEY, signature);
    } catch {
      // Storage blocked: dismissed for this visit only.
    }
  };
  return (
    <div className="mx-auto w-full max-w-[1160px] px-6 pt-6">
      <Notice tone="warn" role="status">
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-2">
            <b>Fanout's configuration needs attention</b>
            <ul className="flex list-disc flex-col gap-1 pl-5">
              {warnings.map((problem) => (
                <li key={`${problem.variable} ${problem.message}`}>
                  <Code>{problem.variable}</Code>: {problem.message} {problem.fix}
                </li>
              ))}
            </ul>
            <a href={`${SOURCE_REPO_URL}#configuration`}>Every variable, explained</a>
          </div>
          <button type="button" className="min-h-11 shrink-0 cursor-pointer font-semibold" onClick={dismiss}>
            Dismiss
          </button>
        </div>
      </Notice>
    </div>
  );
}
