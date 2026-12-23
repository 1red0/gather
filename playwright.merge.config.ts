import { defineConfig } from "@playwright/test";

import { REPORTS } from "./playwright.config";

/**
 * Merges the blob reports of the CI shards (each shard runs part of the
 * tests on its own machine and database) into the reports a whole run writes:
 * `pnpm exec playwright merge-reports --config playwright.merge.config.ts e2e-results/blob`.
 */
export default defineConfig({
  testDir: "e2e",
  reporter: REPORTS,
});
