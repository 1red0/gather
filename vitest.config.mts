import path from "node:path";

import { defineConfig } from "vitest/config";

const database = process.env.TEST_DATABASE_URL ? "PostgreSQL" : "SQLite";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    environment: "node",
    // e2e/ holds the Playwright tests (pnpm test:e2e).
    include: ["tests/**/*.test.ts"],
    setupFiles: ["tests/support/setup.ts"],
    // On SQLite every test file has a database of its own (tests/support/setup.ts), so they run side by side.
    // On PostgreSQL they share one, so they run one after another.
    fileParallelism: !process.env.TEST_DATABASE_URL,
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
    // Which server and helper code the tests run (`pnpm test --coverage`,
    // always on CI): an HTML report in test-results/coverage. The screens
    // (src/features/*/ui) are covered by the end-to-end tests in e2e/ instead.
    coverage: {
      enabled: !!process.env.CI,
      provider: "v8",
      include: [
        "src/server/**",
        "src/shared/**/*.ts",
        "src/features/*/{model,pdf,server}/**",
        "src/app/api/**",
        "src/proxy.ts",
      ],
      // lcov.info is what SonarQube Cloud reads (the SonarQube job in ci.yml).
      reporter: ["text-summary", "html", "json-summary", "lcov"],
      reportsDirectory: "test-results/coverage",
      // Below 80% on any of these, the test run fails (and CI with it).
      thresholds: { lines: 80, statements: 80, functions: 80, branches: 80 },
    },
  },
});
