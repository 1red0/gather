/**
 * Checks the guides for agents (AGENTS.md, CLAUDE.md and docs/guides/), on every PR: a file they
 * name has to exist, so when one moves, its guide follows, and AGENTS.md has to lead to every guide.
 */
import fs from "node:fs";
import path from "node:path";

import { fail } from "./actions.ts";

const GUIDES = "docs/guides";
/** Whole paths only: `<name>`, `*` and `…` stand for something else each time. */
const PATH = /`((?:src|tests|e2e|scripts|docs|\.github)\/[\w./()-]+)`/g;
const LINK = /\]\(((?!https?:)[^)#\s]+)\)/g;

/** What a pattern's group finds in a text. */
const found = (text: string, pattern: RegExp): string[] => [...text.matchAll(pattern)].map(([, name = ""]) => name);

/** What is wrong with the guides of the repository in this folder. */
export function guideProblems(root: string): string[] {
  const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8");
  const linksOf = (file: string) =>
    found(read(file), LINK).map((link) => path.posix.join(path.posix.dirname(file), link));

  const guides = fs.readdirSync(path.join(root, GUIDES)).map((name) => `${GUIDES}/${name}`);
  const missing = ["AGENTS.md", "CLAUDE.md", ...guides].flatMap((file) =>
    [...found(read(file), PATH), ...linksOf(file)]
      .filter((named) => !fs.existsSync(path.join(root, named)))
      .map((named) => `${file} names ${named}, which doesn't exist.`),
  );
  const listed = linksOf("AGENTS.md");
  const unlisted = guides.filter((guide) => !listed.includes(guide));
  return [...missing, ...unlisted.map((guide) => `AGENTS.md doesn't link to ${guide}.`)];
}

export function checkGuides(): void {
  const problems = guideProblems(process.cwd());
  if (problems.length > 0) fail(problems.join(" "));
  else console.log("The guides name only files that exist.");
}
