import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests: a real browser against the production build
 * (`pnpm build` first), with its own SQLite database that is created fresh
 * for every run (e2e/prepare-db.ts). Run with `pnpm test:e2e`.
 *
 * Two browsers: desktop Chrome, and Safari on iPhone (WebKit with the
 * iPhone's screen size, touch and user agent), where most layout bugs were.
 */
const PORT = Number(process.env.E2E_PORT ?? 3100);
const baseURL = `http://localhost:${PORT}`;
const CI = !!process.env.CI;

/** Lets a machine with another Chromium build run the tests locally. */
const chromium = {
  ...devices["Desktop Chrome"],
  launchOptions: process.env.E2E_CHROMIUM_PATH ? { executablePath: process.env.E2E_CHROMIUM_PATH } : {},
};

/** The session the "setup" project signs in with, reused by every test. */
export const STORAGE_STATE = "e2e/.auth/user.json";

export default defineConfig({
  testDir: "e2e",
  outputDir: "e2e-results/output",
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  workers: CI ? 2 : undefined,
  // On CI: annotate failures on the PR, add a summary to the run page, and
  // write an HTML report (with traces and screenshots of failures) and a
  // JUnit file to e2e-results/, which the workflow uploads as an artifact.
  reporter: CI
    ? [
        ["github"],
        ["list"],
        ["html", { outputFolder: "e2e-results/report", open: "never" }],
        ["junit", { outputFile: "e2e-results/junit.xml" }],
        ["./e2e/summary-reporter.ts"],
      ]
    : [["list"], ["html", { outputFolder: "e2e-results/report", open: "never" }]],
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
    {
      name: "desktop-chrome",
      dependencies: ["setup"],
      use: { ...chromium, storageState: STORAGE_STATE },
    },
    {
      name: "iphone-safari",
      dependencies: ["setup"],
      use: { ...devices["iPhone 15"], storageState: STORAGE_STATE },
    },
  ],
  webServer: {
    command: "pnpm exec tsx e2e/prepare-db.ts && pnpm start --port " + PORT,
    url: `${baseURL}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DATABASE_URL: "file:./data/e2e/e2e.db",
      GATHER_INSECURE_COOKIES: "1",
    },
  },
});
