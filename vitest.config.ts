// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

import { defineConfig, type Plugin } from "vitest/config";

/** Loads `.sql` files as text, as wrangler's Text rule does in the real bundle. */
function loadSqlAsText(): Plugin {
  return {
    name: "sql-as-text",
    transform(code, id) {
      return id.endsWith(".sql") ? { code: `export default ${JSON.stringify(code)};`, map: null } : null;
    },
  };
}

/** Tests sit next to the code they cover. */
// Tests sit next to the code they cover: *.test.ts run, *.test-d.ts are type tests.
export default defineConfig({
  plugins: [loadSqlAsText()],
  test: {
    include: ["{worker,shared,web,scripts}/**/*.test.ts"],
    typecheck: { include: ["{worker,shared,web}/**/*.test-d.ts"], tsconfig: "./tsconfig.json" },
    environment: "node",
  },
});
