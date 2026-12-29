/**
 * The scripts of the GitHub workflows, one command each:
 *
 *     node scripts/ci/main.ts <command> [arguments]
 *
 * Node.js runs them as they are, without installing anything, so they may use
 * only what comes with it, and import each other with the `.ts` ending. What
 * they decide is in functions that tests/ci/ checks without GitHub.
 */
import { fail, fromEnv } from "./actions.ts";
import { installBrowsers } from "./browsers.ts";
import { coverageSummary } from "./markdown-report.ts";
import { checkGuides } from "./guides.ts";
import { prTitle } from "./pr-title.ts";
import { findRelease } from "./release.ts";
import { addReleaseReport } from "./release-report.ts";
import { reportSite } from "./report-site.ts";
import { scope, testedMarker } from "./scope.ts";
import { sendFindings, updateIssue } from "./zap-findings.ts";
import { zapSarif } from "./zap-sarif.ts";

type Command = (...args: string[]) => Promise<void> | void;

const COMMANDS = new Map<string | undefined, Command>([
  ["install-browsers", (...browsers) => installBrowsers(browsers)],
  ["scope", scope],
  ["tested-marker", testedMarker],
  ["pr-title", prTitle],
  ["guides", checkGuides],
  ["coverage-summary", coverageSummary],
  [
    "report-site",
    (reports, site) => {
      const [repoUrl, runUrl, sha] = [fromEnv("REPO_URL"), fromEnv("RUN_URL"), fromEnv("GITHUB_SHA")];
      reportSite(reports, site, { repoUrl, runUrl, sha, when: new Date() });
    },
  ],
  ["find-release", findRelease],
  ["release-report", () => addReleaseReport()],
  ["zap-sarif", zapSarif],
  ["zap-send", sendFindings],
  ["zap-issue", updateIssue],
]);

async function main([name, ...args]: string[]): Promise<void> {
  const command = COMMANDS.get(name);
  if (!command) {
    fail(`No such command. There are: ${[...COMMANDS.keys()].join(", ")}.`);
    return;
  }
  try {
    await command(...args);
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
  }
}

void main(process.argv.slice(2));
