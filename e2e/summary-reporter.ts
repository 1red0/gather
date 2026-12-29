import fs from "node:fs";

import type { FullResult, Reporter, TestCase, TestResult } from "@playwright/test/reporter";

type Outcome = "passed" | "failed" | "flaky" | "skipped";
type Results = ReadonlyMap<TestCase, TestResult>;

const OUTCOMES = { expected: "passed", unexpected: "failed", flaky: "flaky", skipped: "skipped" } as const;
const outcomeOf = (test: TestCase): Outcome => OUTCOMES[test.outcome()];
const projectOf = (test: TestCase) => test.parent.project()?.name ?? "";

/** One line for each browser: how many of its tests passed, failed and so on. */
function countLines(tests: TestCase[]): string[] {
  return [...new Set(tests.map(projectOf))].map((project) => {
    const outcomes = tests.filter((test) => projectOf(test) === project).map(outcomeOf);
    const count = (wanted: Outcome) => outcomes.filter((outcome) => outcome === wanted).length;
    return `| ${project} | ${count("passed")} | ${count("failed")} | ${count("flaky")} | ${count("skipped")} |`;
  });
}

/** The first line of an error, without its colours, safe inside a table. */
function shortError(result: TestResult): string {
  const [message = ""] = (result.error?.message ?? "").split("\n");
  return message.replace(/\u001b\[[0-9;]*m/g, "").replace(/[\\|]/g, "\\$&");
}

function failureLines(results: Results): string[] {
  const failed = [...results].filter(([test]) => outcomeOf(test) === "failed");
  if (failed.length === 0) return [];
  const rows = failed.map(
    ([test, last]) => `| ${projectOf(test)} | ${test.titlePath().slice(3).join(" › ")} | ${shortError(last)} |`,
  );
  return ["### Failed", "", "| Browser | Test | Error |", "| --- | --- | --- |", ...rows, ""];
}

function summary(status: FullResult["status"], results: Results): string {
  // The sign-in before the tests is only worth a line when it failed.
  const shown = [...results.keys()].filter((test) => projectOf(test) !== "setup" || outcomeOf(test) !== "passed");
  return [
    `## ${status === "passed" ? "✅" : "❌"} End-to-end tests (Playwright)`,
    "",
    "| Browser | Passed | Failed | Flaky | Skipped |",
    "| --- | ---: | ---: | ---: | ---: |",
    ...countLines(shown),
    "",
    ...failureLines(results),
    "The full report, with screenshots and traces of failures, is in the run's `e2e-report` artifact.",
    "",
  ].join("\n");
}

/**
 * Writes a short Markdown summary of the run to the GitHub Actions run page
 * (GITHUB_STEP_SUMMARY), like the unit test reports: counts per browser and
 * the tests that failed. Does nothing outside GitHub Actions. Playwright calls
 * this with `new`, which gives it the object returned here.
 */
export default function summaryReporter(): Reporter {
  const results = new Map<TestCase, TestResult>();
  return {
    // The last retry wins.
    onTestEnd: (test, result) => void results.set(test, result),
    onEnd({ status }) {
      const file = process.env.GITHUB_STEP_SUMMARY;
      if (file) fs.appendFileSync(file, summary(status, results));
    },
  };
}
