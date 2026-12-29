/** What the scripts of the GitHub workflows decide (scripts/ci). */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { installBrowsers } from "../../scripts/ci/browsers";
import { gateSection, MARKER, releaseReport, withReport } from "../../scripts/ci/markdown-report";
import { titleProblem } from "../../scripts/ci/pr-title";
import { reportSite } from "../../scripts/ci/report-site";
import { suiteResult } from "../../scripts/ci/reports";
import { appFiles, contentsOf, scope, testedRun } from "../../scripts/ci/scope";
import { issueBody } from "../../scripts/ci/zap-findings";
import { routeOf, toSarif, type ZapReport } from "../../scripts/ci/zap-sarif";
import { itemAt } from "@/shared/item-at";

const JUNIT = `<testsuites tests="9"><testsuite name="a" tests="5" failures="1" errors="0" skipped="1" time="61.2">
  <testcase name="x" time="3"/></testsuite><testsuite name="b" tests="4" failures="0" errors="1" skipped="0" time="8.9"/></testsuites>`;

let folder: string;
beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), "gather-ci-"));
});
afterEach(() => {
  vi.unstubAllEnvs();
  process.exitCode = undefined;
  fs.rmSync(folder, { recursive: true });
});

const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
  fs.writeFileSync(path.join(folder, file), text);
};

describe("a PR's title", () => {
  it.each([
    ["feat: add a page", "feature/page"],
    ["fix(rsvp)!: lose no answer", "bugfix/answers"],
    ["docs: explain it", "quiet/readme"],
    ["fix(deps): bump next", "dependabot/npm/next"],
  ])("%s fits %s", (title, branch) => {
    expect(titleProblem(title, branch)).toBeNull();
  });

  it.each([
    ["Add a page", "feature/page"],
    ["feature: add a page", "feature/page"],
    ["feat:", "feature/page"],
    ["fix: a page", "feature/page"],
    ["feat: a page", "hotfix/page"],
    ["feat: a page", "quiet/page"],
    ["ci!: a page", "quiet/page"],
  ])("%s doesn't fit %s", (title, branch) => {
    expect(titleProblem(title, branch)).not.toBeNull();
  });
});

describe("the scope of a CI run", () => {
  /** Runs the job's script for an event, with GitHub answering from these addresses. */
  async function quiet(env: Record<string, string>, answers: Record<string, unknown> = {}) {
    const printed = vi.spyOn(console, "log").mockReturnValue();
    vi.spyOn(console, "error").mockReturnValue();
    const settings = { REPO: "o/r", GH_TOKEN: "t", RUNS_URL: "runs", PR: "7", GITHUB_SHA: "abc", ...env };
    for (const [name, value] of Object.entries(settings)) vi.stubEnv(name, value);
    vi.stubGlobal("fetch", async (url: string) => {
      const known = Object.entries(answers).find(([address]) => url.includes(address));
      return known ? Response.json(known[1]) : new Response("", { status: 500 });
    });
    await scope();
    const output = printed.mock.calls.join("\n");
    vi.restoreAllMocks();
    return output;
  }
  const pull = (branch: string) => ({ GITHUB_EVENT_NAME: "pull_request", GITHUB_HEAD_REF: branch });
  const merged = (branch: string) => ({ "commits/abc/pulls": [{ merged_at: "now", head: { ref: branch } }] });
  const artifacts = {
    artifacts: [{ expired: false, workflow_run: { id: 5, repository_id: 1, head_repository_id: 1 } }],
  };
  const push = { GITHUB_EVENT_NAME: "push" };

  it("runs everything for an app PR and by hand, and nothing for the release PR", async () => {
    expect(await quiet(pull("feature/x"))).toBe("quiet=false");
    expect(await quiet({ GITHUB_EVENT_NAME: "workflow_dispatch" })).toBe("quiet=false");
    expect(await quiet(pull("release-please--main"))).toBe("quiet=true");
  });

  it("skips a quiet PR, and fails one that changes the app", async () => {
    expect(await quiet(pull("quiet/x"), { "pulls/7/files": [{ filename: "README.md" }] })).toBe("quiet=true");
    expect(process.exitCode).toBeUndefined();
    await quiet(pull("quiet/x"), { "pulls/7/files": [{ filename: "src/proxy.ts" }] });
    expect(process.exitCode).toBe(1);
  });

  const file = (path: string, sha = "1") => ({ path, sha, type: "blob", mode: "100644" });
  const files = (...tree: Array<ReturnType<typeof file>>) => ({ "git/trees/abc": { truncated: false, tree } });
  /** The marker of a commit with these files. */
  async function markerOf(answer: Record<string, unknown>) {
    vi.stubEnv("REPO", "o/r").stubEnv("GH_TOKEN", "t");
    vi.stubGlobal("fetch", () => Promise.resolve(Response.json(answer["git/trees/abc"])));
    return `name=tested-${await contentsOf("abc")}`;
  }

  it("skips a PR brought up to date with nothing but texts", async () => {
    const marker = { [await markerOf(files(file("src/a.ts"), file("README.md")))]: artifacts };
    const updated = (...tree: Array<ReturnType<typeof file>>) =>
      quiet(pull("feature/x"), { ...files(...tree), ...marker });
    expect(await updated(file("src/a.ts"), file("README.md", "2"), file("docs/new.md"))).toBe("quiet=true");
    expect(await updated(file("src/a.ts", "2"), file("README.md"))).toBe("quiet=false");
    expect(await updated(file("src/a.ts"), file("docs/openapi.json"))).toBe("quiet=false");
    // Too many files for GitHub to list.
    const cut = { "git/trees/abc": { truncated: true, tree: [file("src/a.ts")] } };
    expect(await quiet(pull("feature/x"), { ...cut, ...marker })).toBe("quiet=false");
  });

  it("skips a merge only when its exact files were tested, and never a release", async () => {
    const marker = await markerOf(files(file("src/a.ts")));
    const tested = { ...files(file("src/a.ts")), [marker]: artifacts };
    expect(await quiet(push, { ...merged("feature/x"), ...tested })).toBe("quiet=true");
    expect(await quiet(push, { ...merged("feature/x"), ...tested, [marker]: { artifacts: [] } })).toBe("quiet=false");
    // GitHub can't say what was tested.
    expect(await quiet(push, merged("feature/x"))).toBe("quiet=false");
    expect(await quiet(push, { ...merged("release-please--main"), ...tested })).toBe("quiet=false");
    expect(await quiet(push, merged("quiet/x"))).toBe("quiet=true");
  });

  it("trusts no expired marker and none from a fork", () => {
    const run = { id: 5, repository_id: 1, head_repository_id: 1 };
    expect(testedRun([{ expired: true, workflow_run: run }])).toBeUndefined();
    expect(testedRun([{ expired: false, workflow_run: { ...run, head_repository_id: 2 } }])).toBeUndefined();
    expect(testedRun([{ expired: false, workflow_run: run }])).toBe(5);
  });

  it("knows the files that aren't the app's", () => {
    const quietFiles = ["docs/a.png", "AGENTS.md", ".github/workflows/ci.yml", "vercel.json", "LICENSE"];
    expect(appFiles([...quietFiles, "package.json", "src/docs/x.ts"])).toEqual(["package.json", "src/docs/x.ts"]);
  });
});

describe("installing the browsers", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** The commands that were run, without their time limit; the first `failures` of those that match fail. */
  const commandsOf = (failing: RegExp, failures: number) => {
    const commands: string[] = [];
    let left = failures;
    const run = (command: string, args: string[]) => {
      const line = [command, ...args].join(" ").replace(/ ?timeout --kill-after=10 180 \S+ \S+cli.js/, "");
      commands.push(line.trim());
      return !(failing.test(line) && left-- > 0);
    };
    return { commands, run };
  };

  it("installs the system packages as root, then the browsers", () => {
    const { commands, run } = commandsOf(/never/, 0);
    installBrowsers(["chromium", "webkit"], run);
    expect(commands).toEqual(["sudo install-deps chromium webkit", "install chromium webkit"]);
  });

  it("starts again after a try that failed or hung, from Ubuntu's own server, once the packages are put right", () => {
    const { commands, run } = commandsOf(/install-deps/, 1);
    installBrowsers(["webkit"], run);
    expect(commands).toEqual([
      "sudo install-deps webkit",
      "sudo dpkg --configure -a",
      "sudo sed --in-place /azure/d /etc/apt/apt-mirrors.txt",
      "sudo install-deps webkit",
      "install webkit",
    ]);
  });

  it("fails the step after the last try", () => {
    const { commands, run } = commandsOf(/install chromium/, 9);
    expect(() => installBrowsers(["chromium"], run)).toThrow("in 4 tries");
    expect(commands).toHaveLength(5);
  });
});

describe("the test reports", () => {
  it("add up a JUnit file's suites", () => {
    expect(suiteResult(JUNIT)).toEqual(["❌ Failed", "6", "2", "1", "1m 10s"]);
    expect(suiteResult('<testsuite name="a" tests="2" time="3"/>')).toEqual(["✅ Passed", "2", "0", "0", "3s"]);
    expect(suiteResult(null)[0]).toBe("➖ No report");
  });

  it("go into a release's notes once, in place of the last one", () => {
    write("e2e-report/junit.xml", JUNIT);
    const report = releaseReport(folder, "https://run", null);
    expect(report).toContain("| End-to-end tests (Playwright) | ❌ Failed | 6 | 2 | 1 | 1m 10s |");
    expect(report).toContain("SonarQube result not available.");
    const notes = withReport("What changed\n\n", report);
    expect(withReport(notes, report)).toBe(notes);
    expect(notes.split(MARKER)).toHaveLength(2);
  });

  it("say what SonarQube's figures mean", () => {
    const conditions = [
      { status: "OK", metricKey: "new_coverage", actualValue: "91", errorThreshold: "80" },
      { status: "ERROR", metricKey: "new_security_rating", actualValue: "2", errorThreshold: "1" },
    ];
    expect(gateSection({ projectStatus: { status: "ERROR", conditions } })).toEqual(
      expect.arrayContaining([
        "Quality gate: **❌ Failed**",
        "| ✅ Coverage (new code) | 91% | at least 80% |",
        "| ❌ Security rating (new code) | B | A or better |",
      ]),
    );
  });

  it("become a site that links to each report there is", () => {
    write("reports/test-report-sqlite/html/index.html", "report");
    const total = { pct: 90, covered: 9, total: 10 };
    const coverage = { total: { lines: total, statements: total, functions: total, branches: total } };
    write("reports/test-report-sqlite/coverage/coverage-summary.json", JSON.stringify(coverage));
    const site = path.join(folder, "site");
    const build = { repoUrl: "https://repo", runUrl: "https://run?a&b", sha: "0123456789", when: new Date(0) };
    reportSite(path.join(folder, "reports"), site, build);
    const page = fs.readFileSync(path.join(site, "index.html"), "utf8");
    expect(page).toContain('<a href="test-report-sqlite/">Unit and API tests (SQLite)</a>');
    expect(page).toContain("<td>End-to-end tests (Playwright)</td><td>➖ No report</td>");
    expect(page).toContain("<td>Lines</td><td>90%</td><td>9 / 10</td>");
    expect(page).toContain('href="https://run?a&amp;b"');
    expect(page).toContain("1970-01-01 00:00 UTC");
    expect(fs.existsSync(path.join(site, "test-report-sqlite/index.html"))).toBe(true);
  });
});

describe("ZAP's findings", () => {
  const instance = { uri: "http://localhost/api/v1/guests/7?x=1", method: "GET", param: "x", evidence: "e" };
  const alert = {
    alert: "Rule",
    alertRef: "1-2",
    riskcode: "2",
    confidence: "2",
    cweid: "79",
    desc: "<p>What</p><p>it is</p>",
    solution: "",
    reference: "",
    instances: [instance, { ...instance, uri: "http://localhost/api/v1/guests/8" }, { ...instance, param: "y" }],
  };
  const routes = [routeOf("src/app/(planner)/guests/page.tsx"), routeOf("src/app/api/v1/guests/[id]/route.ts")];
  const convert = (...alerts: ZapReport["site"][number]["alerts"]) =>
    itemAt(toSarif({ site: [{ alerts }] }, routes).runs, 0);

  it("point at the route that answers, once per rule, file, method and parameter", () => {
    const { results, tool } = convert(alert);
    expect(results.map(({ locations }) => itemAt(locations, 0).physicalLocation.artifactLocation.uri)).toEqual([
      "src/app/api/v1/guests/[id]/route.ts",
      "src/app/api/v1/guests/[id]/route.ts",
    ]);
    expect(itemAt(results, 0).message.text).toBe("Rule: GET /api/v1/guests/7\nParameter: x\nEvidence: e");
    expect(tool.driver.rules).toMatchObject([
      { id: "zap/1-2", fullDescription: { text: "What\n\nit is" }, help: { text: "Rule" } },
    ]);
  });

  it("leave out what is informational or marked as a false positive", () => {
    expect(convert({ ...alert, riskcode: "0" }, { ...alert, confidence: "0" }).results).toEqual([]);
  });

  it("fall back to the app's settings, and to a page by its address without groups", () => {
    const at = (uri: string) =>
      itemAt(itemAt(convert({ ...alert, instances: [{ ...instance, uri }] }).results, 0).locations, 0).physicalLocation
        .artifactLocation.uri;
    expect(at("http://localhost/nowhere")).toBe("next.config.ts");
    expect(at("http://localhost/guests")).toBe("src/app/(planner)/guests/page.tsx");
  });

  it("are only links in the issue, as everyone can read it", () => {
    expect(issueBody(["https://alert/1"], "https://all")).toContain("- https://alert/1\n");
  });
});
