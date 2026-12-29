import { randomUUID } from "node:crypto";

import { defineConfig, devices, type ReporterDescription } from "@playwright/test";

import { itemAt } from "./src/shared/item-at";

/**
 * End-to-end tests: a real browser against a production build made for
 * plain http://localhost (GATHER_PLAIN_HTTP, see src/server/plain-http.ts), with
 * its own SQLite database that is created fresh for every run
 * (e2e/prepare-db.ts). Run with `pnpm test:e2e`; set E2E_SKIP_BUILD=1 to
 * reuse the last build while writing tests.
 *
 * Two browsers: desktop Chrome, and Safari on iPhone (WebKit with the
 * iPhone's screen size, touch and user agent), where most layout bugs were.
 */
const PORT = Number(process.env.E2E_PORT ?? 3100);
const baseURL = `http://localhost:${PORT}`;
const CI = !!process.env.CI;

// Turns Sign in with Google on, with a made-up client: the server signs its
// cookies with the secret, and google.spec.ts signs one like it. New for every
// run; the tests' processes and the server get the same one from this process.
process.env.GOOGLE_CLIENT_ID ??= "e2e-client";
process.env.GOOGLE_CLIENT_SECRET ??= randomUUID();

/** Lets a machine with another Chromium build run the tests locally. */
const chromium = {
  ...devices["Desktop Chrome"],
  launchOptions: process.env.E2E_CHROMIUM_PATH ? { executablePath: process.env.E2E_CHROMIUM_PATH } : {},
};

/**
 * The reports a CI run keeps (uploaded by the workflow from e2e-results/): an
 * HTML report with traces and screenshots of failures, a JUnit file, and a
 * summary on the GitHub Actions run page.
 */
export const REPORTS: ReporterDescription[] = [
  ["html", { outputFolder: "e2e-results/report", open: "never" }],
  ["junit", { outputFile: "e2e-results/junit.xml" }],
  ["./e2e/summary-reporter.ts"],
];

/** The session the "setup" project signs in with, reused by every test. */
export const STORAGE_STATE = "e2e/.auth/user.json";

/** Tests that change data every other test relies on: see the "wedding-party" project. */
const RUN_LAST = /(?:wedding-party|wedding-colours)\.spec\.ts/;

export default defineConfig({
  testDir: "e2e",
  outputDir: "e2e-results/output",
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  ...(CI && { workers: 2 }),
  // On CI: annotate failures on the PR and list tests in the log. A whole
  // run also writes the reports below; a shard (E2E_SHARD, one of the CI
  // machines that each run part of the tests) writes a blob report instead,
  // which playwright.merge.config.ts turns into the same reports.
  reporter: CI
    ? [
        ["github"],
        ["list"],
        ...(process.env.E2E_SHARD ? [["blob", { outputDir: "e2e-results/blob" }] as const] : REPORTS),
      ]
    : [["list"], itemAt(REPORTS, 0)],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // The app's default language, which guests see.
    locale: "ro-RO",
    timezoneId: "Europe/Bucharest",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/, use: chromium },
    { name: "seed", testMatch: /seed\.setup\.ts/, dependencies: ["setup"], teardown: "wedding-party", use: chromium },
    {
      name: "desktop-chrome",
      dependencies: ["seed"],
      testIgnore: RUN_LAST,
      use: { ...chromium, storageState: STORAGE_STATE },
    },
    {
      name: "iphone-safari",
      dependencies: ["seed"],
      testIgnore: RUN_LAST,
      use: { ...devices["iPhone 15"], storageState: STORAGE_STATE },
    },
    // Tests that change the shared mock wedding (the wedding party table, its colours and look)
    // run once the others are done, so they don't pull it from under them: as
    // the seed's teardown, which runs after every project that needs the seed.
    // (A project that depended on both browsers instead tied every test to one
    // CI shard, leaving the other shard empty.)
    {
      name: "wedding-party",
      testMatch: RUN_LAST,
      use: { ...chromium, storageState: STORAGE_STATE },
    },
  ],
  webServer: {
    command: [
      ...(process.env.E2E_SKIP_BUILD ? [] : ["pnpm build"]),
      "pnpm exec tsx e2e/prepare-db.ts",
      `pnpm start --port ${PORT}`,
    ].join(" && "),
    url: `${baseURL}/api/health`,
    reuseExistingServer: false,
    // Includes the production build.
    timeout: 600_000,
    env: {
      DATABASE_URL: "file:./data/e2e/e2e.db",
      ATTACHMENTS_DIR: "data/e2e/attachments",
      GATHER_PLAIN_HTTP: "1",
    },
  },
});
