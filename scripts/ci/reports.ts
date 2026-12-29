/**
 * Reads the reports a CI run leaves. Its artifacts lie side by side in one
 * folder: test-report-sqlite/ and test-report-postgres/ (Vitest: junit.xml and
 * coverage/coverage-summary.json) and e2e-report/ (Playwright: junit.xml).
 */
import fs from "node:fs";
import path from "node:path";

/** Each suite's name, artifact, and the folder in it that holds the HTML report. */
export const SUITES = [
  { name: "Unit and API tests (SQLite)", artifact: "test-report-sqlite", html: "html" },
  { name: "Unit and API tests (PostgreSQL)", artifact: "test-report-postgres", html: "html" },
  { name: "End-to-end tests (Playwright)", artifact: "e2e-report", html: "report" },
] as const;

export const SQLITE_COVERAGE = "test-report-sqlite/coverage";
export const COVERAGE_TITLE = "Unit test coverage (server and helpers)";

const read = (file: string): string | null => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null);

const numberIn = (tag: string, attribute: string): number =>
  Number(new RegExp(`\\s${attribute}="([^"]*)"`).exec(tag)?.[1] ?? 0);

/** What every kind of report says about a suite, in the order of SUITE_HEADINGS. */
export type SuiteResult = readonly [result: string, passed: string, failed: string, skipped: string, time: string];
export const SUITE_HEADINGS = ["Suite", "Result", "Passed", "Failed", "Skipped", "Time"];

export function duration(seconds: number): string {
  const whole = Math.round(seconds);
  return whole < 60 ? `${whole}s` : `${Math.floor(whole / 60)}m ${whole % 60}s`;
}

/** The totals of a JUnit file, summed over its test suites. */
export function suiteResult(junit: string | null): SuiteResult {
  if (junit === null) return ["➖ No report", "", "", "", ""];
  const suites = junit.match(/<testsuite\s[^>]*>/g) ?? [];
  const total = (attribute: string) => suites.reduce((sum, suite) => sum + numberIn(suite, attribute), 0);
  const failed = total("failures") + total("errors");
  const skipped = total("skipped");
  return [
    failed ? "❌ Failed" : "✅ Passed",
    String(total("tests") - failed - skipped),
    String(failed),
    String(skipped),
    duration(total("time")),
  ];
}

export const readSuite = (reports: string, artifact: string): SuiteResult =>
  suiteResult(read(path.join(reports, artifact, "junit.xml")));

type Coverage = Record<
  "lines" | "statements" | "functions" | "branches",
  { pct: number; covered: number; total: number }
>;

/** How much of the code the unit tests run: a name, its percentage and the count behind it; null without a report. */
export function readCoverage(folder: string): Array<readonly [string, string, string]> | null {
  const json = read(path.join(folder, "coverage-summary.json"));
  if (json === null) return null;
  const { total } = JSON.parse(json) as { total: Coverage };
  return (["lines", "statements", "functions", "branches"] as const).map((key) => [
    `${key.charAt(0).toUpperCase()}${key.slice(1)}`,
    `${total[key].pct}%`,
    `${total[key].covered} / ${total[key].total}`,
  ]);
}
