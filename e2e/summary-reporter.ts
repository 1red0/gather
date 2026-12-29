import fs from "node:fs";

import type { FullResult, Reporter, TestCase, TestResult } from "@playwright/test/reporter";

/**
 * Writes a short Markdown summary of the run to the GitHub Actions run page
 * (GITHUB_STEP_SUMMARY), like the unit test reports: counts per browser and
 * the tests that failed. Does nothing outside GitHub Actions.
 */
export default class SummaryReporter implements Reporter {
  private readonly results = new Map<TestCase, TestResult>();

  onTestEnd(test: TestCase, result: TestResult) {
    this.results.set(test, result); // The last retry wins.
  }

  onEnd(result: FullResult) {
    const file = process.env.GITHUB_STEP_SUMMARY;
    if (!file) return;

    const byProject = new Map<string, { passed: number; failed: number; flaky: number; skipped: number }>();
    const failures: string[] = [];
    for (const [test, last] of this.results) {
      const project = test.parent.project()?.name ?? "";
      if (project === "setup" && test.outcome() === "expected") continue;
      const counts = byProject.get(project) ?? { passed: 0, failed: 0, flaky: 0, skipped: 0 };
      const outcome = test.outcome();
      if (outcome === "expected") counts.passed++;
      else if (outcome === "flaky") counts.flaky++;
      else if (outcome === "skipped") counts.skipped++;
      else {
        counts.failed++;
        const message = (last.error?.message ?? "").split("\n")[0].replace(/\u001b\[[0-9;]*m/g, "");
        failures.push(
          `| ${project} | ${test.titlePath().slice(3).join(" › ")} | ${message.replace(/[\\|]/g, "\\$&")} |`,
        );
      }
      byProject.set(project, counts);
    }

    const icon = result.status === "passed" ? "✅" : "❌";
    const lines = [
      `## ${icon} End-to-end tests (Playwright)`,
      "",
      "| Browser | Passed | Failed | Flaky | Skipped |",
      "| --- | ---: | ---: | ---: | ---: |",
      ...[...byProject].map(([project, c]) => `| ${project} | ${c.passed} | ${c.failed} | ${c.flaky} | ${c.skipped} |`),
      "",
    ];
    if (failures.length)
      lines.push("### Failed", "", "| Browser | Test | Error |", "| --- | --- | --- |", ...failures, "");
    lines.push("The full report, with screenshots and traces of failures, is in the run's `e2e-report` artifact.", "");
    fs.appendFileSync(file, lines.join("\n"));
  }
}
