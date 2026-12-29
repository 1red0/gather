/**
 * The scripts of the GitHub workflows, one command each:
 *
 *     node scripts/ci/main.ts <command> [arguments]
 *
 * Node.js runs them as they are, without installing anything, so they may use
 * only what comes with it, and import each other with the `.ts` ending. What
 * they decide is in functions that tests/ci/ checks without GitHub.
 */
import fs from "node:fs";

import { fail, fromEnv } from "./actions.ts";
import { installBrowsers } from "./browsers.ts";
import { coverageSummary, releaseReport, withReport, type Gate } from "./markdown-report.ts";
import { prTitle } from "./pr-title.ts";
import { findRelease } from "./release.ts";
import { reportSite } from "./report-site.ts";
import { scope, testedMarker } from "./scope.ts";
import { sendFindings, updateIssue } from "./zap-findings.ts";
import { zapSarif } from "./zap-sarif.ts";

type Command = (...args: string[]) => Promise<void> | void;

/** SonarQube's answer about main, if the workflow could get one. */
const readGate = (file: string): Gate | null =>
  fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")) as Gate) : null;

const COMMANDS = new Map<string | undefined, Command>([
  ["install-browsers", (...browsers) => installBrowsers(browsers)],
  ["scope", scope],
  ["tested-marker", testedMarker],
  ["pr-title", prTitle],
  ["coverage-summary", coverageSummary],
  [
    "report-site",
    (reports, site) => {
      const [repoUrl, runUrl, sha] = [fromEnv("REPO_URL"), fromEnv("RUN_URL"), fromEnv("GITHUB_SHA")];
      reportSite(reports, site, { repoUrl, runUrl, sha, when: new Date() });
    },
  ],
  ["find-release", findRelease],
  [
    "release-notes",
    (reports, gateFile, notesFile) => {
      const report = releaseReport(reports, fromEnv("RUN_URL"), readGate(gateFile));
      fs.writeFileSync(notesFile, withReport(fs.readFileSync(notesFile, "utf8"), report));
    },
  ],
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
