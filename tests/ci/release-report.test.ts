/** The test report that a release gets (scripts/ci/release-report.ts), and which merges Vercel deploys. */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MARKER } from "../../scripts/ci/markdown-report";
import { addReleaseReport, type Command } from "../../scripts/ci/release-report";
import { itemAt } from "@/shared/item-at";

describe("adding the test report to a release", () => {
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const env = { TAG: "v2.0.0", RUN_ID: "7", REPO: "me/app", RUN_URL: "https://run", SONAR_TOKEN: "made-up" };
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  /** Stands in for gh and zip: a run that left one report, and a release with notes. */
  function release(notes: string) {
    const commands: string[] = [];
    let saved = "";
    const run: Command = (command, args) => {
      commands.push([command, ...args].join(" "));
      if (args[1] === "download") {
        const report = path.join(itemAt(args, args.indexOf("--dir") + 1), "test-report-sqlite");
        fs.mkdirSync(report);
        fs.writeFileSync(path.join(report, "junit.xml"), '<testsuite tests="3" failures="0" errors="0" time="2">');
      }
      if (args[1] === "edit") saved = fs.readFileSync(args.at(-1)!, "utf8");
      return args[1] === "view" ? notes : "";
    };
    return { commands, run, notes: () => saved };
  }

  it("replaces an earlier report, says how the gate went and attaches the full reports", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ projectStatus: { status: "OK", conditions: [] } }));
    const it = release(`What changed\n\n${MARKER}\nan old report`);
    await addReleaseReport(it.run);
    expect(it.notes()).toMatch(/^What changed\n\n<!-- test-report -->\n## Test report/);
    expect(it.notes()).not.toContain("an old report");
    expect(it.notes()).toContain("Quality gate: **✅ Passed**");
    expect(it.commands.at(-1)).toMatch(/^gh release upload v2\.0\.0 .*test-report-sqlite-v2\.0\.0\.zip$/);
  });

  it("goes on without SonarQube", async () => {
    const it = release("What changed");
    await addReleaseReport(it.run);
    expect(it.notes()).toContain("SonarQube result not available.");
    expect(it.commands.at(-1)).toMatch(/^gh release upload/);
  });
});

describe("Vercel", () => {
  /** Whether Vercel would build a deployment: it does when the script fails. */
  const builds = (env: Record<string, string>) =>
    spawnSync("bash", [".github/scripts/vercel-ignore-build.sh"], {
      env: { NODE_ENV: "test", PATH: process.env.PATH, ...env },
    }).status === 1;

  it.each([
    [true, { VERCEL_ENV: "production", VERCEL_GIT_COMMIT_MESSAGE: "chore(main): release 1.2.3" }],
    [false, { VERCEL_ENV: "production", VERCEL_GIT_COMMIT_MESSAGE: "feat: add a page" }],
    [true, { VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "feature/page" }],
    [false, { VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "release-please--branches--main" }],
  ])("builds: %s, for %o", (expected, env) => {
    expect(builds(env)).toBe(expected);
  });
});
