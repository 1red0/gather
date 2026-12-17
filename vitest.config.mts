import path from "node:path";

import { defineConfig } from "vitest/config";

const database = process.env.TEST_DATABASE_URL ? "PostgreSQL" : "SQLite";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    environment: "node",
    // e2e/ holds the Playwright tests (pnpm test:e2e).
    include: ["tests/**/*.test.ts"],
    setupFiles: ["tests/setup.ts"],
    // Tests share one database, so run files one after another.
    fileParallelism: false,
    // On CI (GitHub Actions sets CI=true): annotate failures on the PR, add a
    // summary to the run page, and write a JUnit file plus a self-contained
    // HTML report to test-results/, which the workflow uploads as an artifact.
    reporters: process.env.CI
      ? [
          "default",
          ["github-actions", { jobSummary: { title: `Test report (${database})` } }],
          ["junit", { outputFile: "test-results/junit.xml" }],
          ["html", { outputDir: "test-results/html", singleFile: true }],
        ]
      : ["default"],
  },
});
