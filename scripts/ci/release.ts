/** Finds the release a CI run belongs to (.github/workflows/release-report.yml). */
import { fromEnv, printOutput, wait } from "./actions.ts";
import { github, mergedBranch } from "./github.ts";
import { isRelease } from "./scope.ts";

const TRIES = 6;
const SECONDS_BETWEEN = 20;

interface Release {
  tag: string;
  runId: string;
}

/** By hand: the tag's commit, and the last CI run on main for it. */
async function releaseOfTag(tag: string): Promise<Release> {
  const { sha } = await github<{ sha: string }>(`commits/${tag}`);
  const { workflow_runs: runs } = await github<{ workflow_runs: Array<{ id: number }> }>(
    `actions/workflows/ci.yml/runs?branch=main&head_sha=${sha}&per_page=1`,
  );
  const [run] = runs;
  if (!run) throw new Error(`No CI run on main for ${tag} (${sha}).`);
  return { tag, runId: String(run.id) };
}

async function tagOf(sha: string): Promise<string | undefined> {
  const tags = await github<Array<{ ref: string; object: { sha: string } }>>("git/matching-refs/tags/v");
  return tags.find(({ object }) => object.sha === sha)?.ref.replace("refs/tags/", "");
}

/**
 * The tag release-please puts on a release's merge right after it lands, while
 * CI still runs. It is normally there already; waits a little in case it isn't.
 */
async function waitForTag(sha: string, tries = TRIES): Promise<string | undefined> {
  const tag = await tagOf(sha);
  if (tag !== undefined || tries <= 1) return tag;
  await wait(SECONDS_BETWEEN);
  return waitForTag(sha, tries - 1);
}

/** After a CI run on main: its commit's release. Most commits have none. */
async function releaseOfRun(sha: string, runId: string): Promise<Release | null> {
  const tag = isRelease(await mergedBranch(sha)) ? await waitForTag(sha) : await tagOf(sha);
  return tag === undefined ? null : { tag, runId };
}

export async function findRelease(): Promise<void> {
  const tag = fromEnv("TAG");
  const release = tag ? await releaseOfTag(tag) : await releaseOfRun(fromEnv("SHA"), fromEnv("RUN_ID"));
  if (!release) {
    console.error("This commit isn't a release: nothing to do.");
    return;
  }
  console.error(`Release ${release.tag}, CI run ${release.runId}.`);
  printOutput("tag", release.tag);
  printOutput("run_id", release.runId);
}
