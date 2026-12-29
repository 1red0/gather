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
    // The test files run side by side: on SQLite each has a database of its own (tests/support/setup.ts), on
    // PostgreSQL each worker has.
    globalSetup: ["tests/support/postgres-databases.ts"],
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
        "scripts/ci/**",
      ],
      // lcov.info is what SonarQube Cloud reads (the SonarQube job in ci.yml).
      reporter: ["text-summary", "html", "json-summary", "lcov"],
      reportsDirectory: "test-results/coverage",
      // Below any of these the test run fails (and CI with it). They sit just under what the tests
      // reach today: raise them when that grows, never lower them.
      thresholds: { lines: 93, statements: 92, functions: 91, branches: 85 },
    },
  },
});
