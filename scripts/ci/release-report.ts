/** Adds the test report to a release: its notes, and the full reports as zip files (.github/workflows/release-report.yml). */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { fromEnv, tell } from "./actions.ts";
import { releaseReport, withReport, type Gate } from "./markdown-report.ts";
import { SUITES } from "./reports.ts";

const GATE_URL = "https://sonarcloud.io/api/qualitygates/project_status?projectKey=1red0_gather&branch=main";

/** Runs a command, in a folder of its own if given one, and answers with what it printed. */
export type Command = (command: string, args: string[], folder?: string) => string;

const runCommand: Command = (command, args, folder) => execFileSync(command, args, { cwd: folder, encoding: "utf8" });

/**
 * SonarQube's quality gate for main, which the CI run has just had analysed. The
 * release gets its report without it too: then it says "not available".
 */
export async function readGate(): Promise<Gate | null> {
  const authorization = `Basic ${Buffer.from(`${fromEnv("SONAR_TOKEN")}:`).toString("base64")}`;
  const answer = await fetch(GATE_URL, { headers: { authorization } }).catch(() => null);
  if (answer?.ok) return (await answer.json()) as Gate;
  tell("Couldn't read the quality gate from SonarQube Cloud.");
  return null;
}

/** Puts each report's folder in a zip file named after it and the release. */
function zipReports(reports: string, tag: string, run: Command): string[] {
  return fs.readdirSync(reports).map((name) => {
    const zip = path.join(path.dirname(reports), `${name}-${tag}.zip`);
    run("zip", ["-qr", zip, "."], path.join(reports, name));
    return zip;
  });
}

/** Downloads the CI run's reports (not its other artifacts), and adds them to the release. */
export async function addReleaseReport(run: Command = runCommand): Promise<void> {
  const [tag, runId, repo] = [fromEnv("TAG"), fromEnv("RUN_ID"), fromEnv("REPO")];
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "release-"));
  const reports = path.join(work, "reports");
  fs.mkdirSync(reports);
  const wanted = SUITES.flatMap(({ artifact }) => ["--pattern", artifact]);
  run("gh", ["run", "download", runId, "--repo", repo, "--dir", reports, ...wanted]);

  const notes = run("gh", ["release", "view", tag, "--repo", repo, "--json", "body", "--jq", ".body"]);
  const notesFile = path.join(work, "notes.md");
  fs.writeFileSync(notesFile, withReport(notes, releaseReport(reports, fromEnv("RUN_URL"), await readGate())));
  run("gh", ["release", "edit", tag, "--repo", repo, "--notes-file", notesFile]);
  run("gh", ["release", "upload", tag, "--repo", repo, "--clobber", ...zipReports(reports, tag, run)]);
  console.log(`### Test report added to ${tag}\nhttps://github.com/${repo}/releases/tag/${tag}`);
}
