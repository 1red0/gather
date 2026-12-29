/** Requests to GitHub's API about this repository, with the job's own token (GH_TOKEN, REPO). */
import { fromEnv } from "./actions.ts";

const PER_PAGE = 100;

interface Options {
  method?: "GET" | "POST" | "PATCH";
  body?: Record<string, unknown>;
}

/** What GitHub answers for an address under the repository's own; anything but a success throws. */
export async function github<Answer>(path: string, { method = "GET", body }: Options = {}): Promise<Answer> {
  const response = await fetch(`https://api.github.com/repos/${fromEnv("REPO")}/${path}`, {
    method,
    headers: { accept: "application/vnd.github+json", authorization: `Bearer ${fromEnv("GH_TOKEN")}` },
    ...(body && { body: JSON.stringify(body) }),
  });
  if (!response.ok) throw new Error(`GitHub answered ${response.status} to ${method} ${path}`);
  return (await response.json()) as Answer;
}

/** Every page of a list, one after the other. */
export async function githubList<Item>(path: string, page = 1): Promise<Item[]> {
  const items = await github<Item[]>(`${path}${path.includes("?") ? "&" : "?"}per_page=${PER_PAGE}&page=${page}`);
  return items.length < PER_PAGE ? items : [...items, ...(await githubList<Item>(path, page + 1))];
}

interface PullRequest {
  merged_at: string | null;
  head: { ref: string };
}

/** The branch of the PR whose merge made a commit on main; empty when none did. */
export async function mergedBranch(sha: string): Promise<string> {
  const pulls = await github<PullRequest[]>(`commits/${sha}/pulls`);
  return pulls.find((pull) => pull.merged_at !== null)?.head.ref ?? "";
}
