/**
 * Decides whether a CI run needs its checks and tests (the Scope job in
 * .github/workflows/ci.yml). They are skipped for:
 *
 * - quiet/ branches, which don't change the app. One that does fails here.
 * - Release PRs, which only change the version and CHANGELOG.md: their code is
 *   main's, already tested. Their merge runs everything, since the release
 *   report, SonarQube and the report site read that run.
 * - Any other merge whose files are exactly those its PR's run tested (the
 *   "tested" job leaves a marker). If main had moved on, the mix is new and
 *   everything runs.
 */
import { fail, fromEnv, printOutput, tell } from "./actions.ts";
import { github, githubList, mergedBranch } from "./github.ts";

const QUIET_PATHS = [
  /\.(?:md|txt)$/,
  /^LICENSE$/,
  /^docs\//,
  /^\.github\//,
  /^(?:vercel|release-please-config)\.json$/,
  /^sonar-project\.properties$/,
];

export const isQuiet = (branch: string): boolean => branch.startsWith("quiet/");
export const isRelease = (branch: string): boolean => branch.startsWith("release-please--");

/** The files a quiet/ branch may not change. */
export const appFiles = (files: string[]): string[] =>
  files.filter((file) => !QUIET_PATHS.some((allowed) => allowed.test(file)));

interface Artifact {
  expired: boolean;
  workflow_run: { id: number; repository_id: number; head_repository_id: number };
}

/** The run that tested these files, never a fork's. */
export const testedRun = (artifacts: Artifact[]): number | undefined =>
  artifacts.find(({ expired, workflow_run: run }) => !expired && run.head_repository_id === run.repository_id)
    ?.workflow_run.id;

/** The id of the exact contents of all files of a commit. */
export async function treeOf(sha: string): Promise<string> {
  const commit = await github<{ tree: { sha: string } }>(`git/commits/${sha}`);
  return commit.tree.sha;
}

/** The run that tested a commit's files, if any. When GitHub can't say, the tests run. */
async function findTestedRun(sha: string): Promise<number | undefined> {
  try {
    const { artifacts } = await github<{ artifacts: Artifact[] }>(`actions/artifacts?name=tested-${await treeOf(sha)}`);
    return testedRun(artifacts);
  } catch (error) {
    console.error(`Couldn't look up what was tested: ${String(error)}`);
    return undefined;
  }
}

/** Why a PR needs no checks, or null when it does. */
async function skipPullRequest(branch: string): Promise<string | null> {
  if (isRelease(branch)) return `Release PR (${branch}): only the version and changelog change.`;
  if (!isQuiet(branch)) return null;
  const files = await githubList<{ filename: string }>(`pulls/${fromEnv("PR")}/files`);
  const others = appFiles(files.map(({ filename }) => filename));
  if (others.length > 0)
    fail(
      `quiet/ branches may only change docs and GitHub config (see scripts/ci/scope.ts). Use a feature/ or bugfix/ branch for: ${others.join(", ")}`,
    );
  return `quiet/ branch (${branch}): the app doesn't change.`;
}

/** Why a commit on main needs no checks, or null when it does. */
async function skipMerge(sha: string): Promise<string | null> {
  const branch = await mergedBranch(sha);
  if (isQuiet(branch)) return `Merge of a quiet/ branch (${branch}): the app doesn't change.`;
  if (isRelease(branch)) return null;
  const run = await findTestedRun(sha);
  return run === undefined ? null : `The PR's CI run tested exactly this code: ${fromEnv("RUNS_URL")}/${run}`;
}

export async function scope(): Promise<void> {
  const event = fromEnv("GITHUB_EVENT_NAME");
  const reasons = new Map([
    ["pull_request", () => skipPullRequest(fromEnv("GITHUB_HEAD_REF"))],
    ["push", () => skipMerge(fromEnv("GITHUB_SHA"))],
  ]);
  const reason = (await reasons.get(event)?.()) ?? null;
  if (reason) tell(`${reason} Skipping checks and tests.`);
  printOutput("quiet", String(reason !== null));
}

/** The name of the marker a tested commit leaves (the "tested" job), for scope() on its merge. */
export async function testedMarker(): Promise<void> {
  printOutput("name", `tested-${await treeOf(fromEnv("GITHUB_SHA"))}`);
}
