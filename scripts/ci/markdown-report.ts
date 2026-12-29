/** The test report in a release's notes, and the coverage on a CI run's page. */
import fs from "node:fs";

import { tell } from "./actions.ts";
import { COVERAGE_TITLE, readCoverage, readSuite, SQLITE_COVERAGE, SUITE_HEADINGS, SUITES } from "./reports.ts";

/** Where the report starts in a release's notes; a new one replaces everything from here on. */
export const MARKER = "<!-- test-report -->";
const NO_GATE = "SonarQube result not available.";

const GATES = new Map([
  ["OK", "✅ Passed"],
  ["ERROR", "❌ Failed"],
  ["WARN", "⚠️ Warning"],
  ["NONE", "➖ Not computed"],
]);

const letter = (rating: string): string =>
  new Map(["A", "B", "C", "D", "E"].map((it, i) => [`${i + 1}`, it])).get(rating) ?? rating;
const rating = { value: letter, limit: (limit: string) => `${letter(limit)} or better` };
const atLeast = { value: (value: string) => `${value}%`, limit: (limit: string) => `at least ${limit}%` };
const atMost = { value: (value: string) => `${value}%`, limit: (limit: string) => `at most ${limit}%` };
const asGiven = { value: String, limit: String };

/** SonarQube's conditions in words, and how their figures read. */
const CONDITIONS = new Map([
  ["new_reliability_rating", { name: "Reliability rating (new code)", ...rating }],
  ["new_security_rating", { name: "Security rating (new code)", ...rating }],
  ["new_maintainability_rating", { name: "Maintainability rating (new code)", ...rating }],
  ["new_coverage", { name: "Coverage (new code)", ...atLeast }],
  ["new_duplicated_lines_density", { name: "Duplicated lines (new code)", ...atMost }],
  ["new_security_hotspots_reviewed", { name: "Security hotspots reviewed (new code)", ...atLeast }],
]);

interface Condition {
  status: string;
  metricKey: string;
  actualValue?: string;
  errorThreshold?: string;
}
export interface Gate {
  projectStatus?: { status: string; conditions?: Condition[] };
}

/** A Markdown table; `left` columns are words, the others are figures. */
export const table = (headings: readonly string[], rows: ReadonlyArray<readonly string[]>, left = 1): string[] => [
  `| ${headings.join(" | ")} |`,
  `| ${headings.map((_, index) => (index < left ? "---" : "---:")).join(" | ")} |`,
  ...rows.map((cells) => `| ${cells.join(" | ")} |`),
];

function conditionRow({ status, metricKey, actualValue = "", errorThreshold = "" }: Condition): string[] {
  const { name, value, limit } = CONDITIONS.get(metricKey) ?? { name: metricKey, ...asGiven };
  return [`${status === "OK" ? "✅" : "❌"} ${name}`, value(actualValue), limit(errorThreshold)];
}

/** What SonarQube says of main; null when it couldn't be asked. */
export function gateSection(gate: Gate | null): string[] {
  if (!gate?.projectStatus) return [NO_GATE];
  const { status, conditions = [] } = gate.projectStatus;
  return [
    `Quality gate: **${GATES.get(status) ?? status}**`,
    "",
    ...(conditions.length > 0 ? table(["Condition", "Value", "Limit"], conditions.map(conditionRow)) : []),
  ];
}

function coverageSection(folder: string): string[] {
  const coverage = readCoverage(folder);
  return coverage ? table(["", "Covered", ""], coverage) : ["No coverage report."];
}

/** The Markdown for a release: each suite's result, the coverage and the quality gate. */
export const releaseReport = (reports: string, runUrl: string, gate: Gate | null): string =>
  [
    MARKER,
    "## Test report",
    "",
    `From the [CI run](${runUrl}) on this release's commit.`,
    "",
    ...table(
      SUITE_HEADINGS,
      SUITES.map(({ name, artifact }) => [name, ...readSuite(reports, artifact)]),
      2,
    ),
    "",
    `### ${COVERAGE_TITLE}`,
    "",
    ...coverageSection(`${reports}/${SQLITE_COVERAGE}`),
    "",
    "### SonarQube Cloud",
    "",
    ...gateSection(gate),
    "",
    "The full reports (HTML test reports, coverage, Playwright traces) are attached below as zip files.",
  ].join("\n");

/** A release's notes with this report in place of an earlier one. */
export const withReport = (notes: string, report: string): string =>
  `${notes.split(MARKER)[0].trimEnd()}\n\n${report}\n`;

/** Puts the unit tests' coverage on the run's page. */
export function coverageSummary(folder: string): void {
  if (!fs.existsSync(folder)) return;
  const where = "The full report is in the run's test-report-sqlite artifact, under coverage/.";
  tell([`## ${COVERAGE_TITLE}`, "", ...coverageSection(folder), "", where].join("\n"));
}
