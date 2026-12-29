/**
 * Checks a PR's title (.github/workflows/pr-title.yml). PRs are squash-merged
 * with their title as the commit message, and release-please reads it to pick
 * the next version, so it must be a Conventional Commit ("feat: ...",
 * "fix(rsvp): ...", "feat!: ...") whose type matches the branch.
 */
import { fail, fromEnv } from "./actions.ts";

const TYPES = ["feat", "fix", "perf", "revert", "refactor", "docs", "test", "build", "ci", "chore", "style"];
const TITLE = /^(?<type>[a-z]+)(?:\([^()]+\))?(?<breaking>!)?: \S/;

interface BranchRule {
  branches: RegExp;
  allows: string[];
  breaking: boolean;
}
const RULES: BranchRule[] = [
  { branches: /^(?:hotfix|bugfix)\//, allows: ["fix", "revert"], breaking: true },
  { branches: /^quiet\//, allows: ["docs", "ci", "chore"], breaking: false },
  { branches: /^feature\//, allows: TYPES.filter((type) => type !== "fix" && type !== "docs"), breaking: true },
];

/** What is wrong with a title on this branch, or null when it fits. Other branches take any type. */
export function titleProblem(title: string, branch: string): string | null {
  const { type = "", breaking } = TITLE.exec(title)?.groups ?? {};
  if (!TYPES.includes(type)) return `"${title}" isn't "type: description", with a type out of ${TYPES.join(", ")}.`;
  const rule = RULES.find(({ branches }) => branches.test(branch));
  if (!rule) return null;
  if (!rule.allows.includes(type)) return `${branch} needs a title of type ${rule.allows.join(", ")}, not ${type}.`;
  return breaking && !rule.breaking ? `${branch} makes no release, so its title can't have a "!".` : null;
}

export function prTitle(): void {
  const problem = titleProblem(fromEnv("TITLE"), fromEnv("GITHUB_HEAD_REF"));
  if (problem) fail(`${problem} Rename the PR or the branch.`);
  else console.log("The title fits the branch.");
}
