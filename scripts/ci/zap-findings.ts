/**
 * Hands ZAP's findings over (.github/workflows/zap.yml): to code scanning,
 * which only people who can push see, and as one open issue while a medium or
 * high one is open there. The repository is public, so the issue and the log
 * never say what a finding is.
 */
import fs from "node:fs";
import { gzipSync } from "node:zlib";

import { fromEnv, tell, wait } from "./actions.ts";
import { github, githubList } from "./github.ts";

const MAIN = "refs/heads/main";
const TITLE = "Look at what the ZAP security scan found";
const TRIES = 30;
const SECONDS_BETWEEN = 5;

/** Waits until code scanning has taken a report in. */
async function waitUntilTaken(id: string, tries = TRIES): Promise<void> {
  const { processing_status: status } = await github<{ processing_status: string }>(`code-scanning/sarifs/${id}`);
  if (status === "complete") return;
  if (status === "failed" || tries <= 1) throw new Error(`Code scanning didn't take the findings (${status}).`);
  await wait(SECONDS_BETWEEN);
  await waitUntilTaken(id, tries - 1);
}

export async function sendFindings(file: string): Promise<void> {
  const sarif = gzipSync(fs.readFileSync(file)).toString("base64");
  const body = { commit_sha: fromEnv("GITHUB_SHA"), ref: MAIN, sarif, tool_name: "ZAP" };
  const { id } = await github<{ id: string }>("code-scanning/sarifs", { method: "POST", body });
  await waitUntilTaken(id);
}

interface Finding {
  html_url: string;
  rule: { security_severity_level: string | null };
}

/** The issue's text: only links, which open for people who can push and say nothing to others. */
export const issueBody = (
  links: string[],
  allUrl: string,
): string => `ZAP attacked a test copy of the app and found something to look at:

${links.map((url) => `- ${url}`).join("\n")}

The details are only on those pages, as this repository is public: please don't describe them here before they are fixed.
Fix each one, or dismiss it on its page with a reason. The next scan then closes this issue.

All of them: ${allUrl}
`;

async function closeIssue(issue: number): Promise<void> {
  await github(`issues/${issue}/comments`, { method: "POST", body: { body: "The last scan found nothing open." } });
  await github(`issues/${issue}`, { method: "PATCH", body: { state: "closed" } });
}

/** Opens, updates or closes the issue about what is open in code scanning. */
export async function updateIssue(): Promise<void> {
  const open = await githubList<Finding>(`code-scanning/alerts?tool_name=ZAP&state=open&ref=${MAIN}`);
  const links = open.filter(({ rule }) => rule.security_severity_level !== "low").map((finding) => finding.html_url);
  const issues = await githubList<{ number: number; title: string }>(
    "issues?state=open&creator=github-actions%5Bbot%5D",
  );
  const issue = issues.find(({ title }) => title === TITLE)?.number;

  if (links.length === 0) {
    tell("No open medium or high findings.");
    if (issue !== undefined) await closeIssue(issue);
    return;
  }
  const body = issueBody(links, `${fromEnv("REPO_URL")}/security/code-scanning?query=is%3Aopen+tool%3AZAP`);
  if (issue !== undefined) await github(`issues/${issue}`, { method: "PATCH", body: { body } });
  else {
    const fields = { title: TITLE, body, labels: ["bug"], assignees: [fromEnv("OWNER")] };
    await github("issues", { method: "POST", body: fields });
  }
}
