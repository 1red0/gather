/**
 * Compares the code with main's: `pnpm quality` fails when any figure got worse. ESLint stops a
 * problem; this stops the ways around it (a comment, a list of exceptions) and what ESLint doesn't
 * read, so every change leaves the code as good as it was, or better.
 *
 *   pnpm quality [the commit to compare with, origin/main when left out]
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

import { ESLint, type Linter } from "eslint";
import tseslint from "typescript-eslint";

import { MAX_CSS_LINES, SIZE_RULES } from "../quality.config.mjs";

/** What each figure counts, by name. Less is always better. */
type Figures = Record<string, number>;
interface Copies {
  statistics: { total: { duplicatedLines: number } };
}
type Suppressions = Record<string, Record<string, { count: number }>>;

const SOURCES = ["src", "scripts", "tests", "e2e"];
/** Whole addresses, so nothing else on the PATH can stand in for them. */
const GIT = "/usr/bin/git";
const TAR = "/usr/bin/tar";
const JSCPD = createRequire(import.meta.url).resolve("jscpd/run-jscpd.js");
const SUPPRESSIONS = "eslint-suppressions.json";
const SIZE_CONFIG: Linter.Config[] = [
  // Only the sizes: no types are needed, so this takes seconds.
  { files: ["**/*.{ts,tsx,mts}"], languageOptions: { parser: tseslint.parser } },
  ...SIZE_RULES,
];

const add = (figures: Figures, name: string, amount: number): void => {
  figures[name] = (figures[name] ?? 0) + amount;
};

const filesOf = (root: string): string[] =>
  SOURCES.map((folder) => path.join(root, folder))
    .filter((folder) => fs.existsSync(folder))
    .flatMap((folder) =>
      fs.readdirSync(folder, { recursive: true, encoding: "utf8" }).map((file) => path.join(folder, file)),
    )
    .filter((file) => fs.statSync(file).isFile());

/** "File has too many lines (420). Maximum allowed is 300." is 120 over. */
function overBy(message: string): number {
  const [found = 0, allowed = 0] = [...message.matchAll(/\d+/g)].slice(-2).map(Number);
  return found - allowed;
}

/** How far files and functions are over their limits, all together. */
async function sizes(root: string): Promise<Figures> {
  const eslint = new ESLint({
    cwd: root,
    overrideConfigFile: true,
    overrideConfig: SIZE_CONFIG,
    allowInlineConfig: false,
  });
  const results = await eslint.lintFiles(SOURCES.map((folder) => `${folder}/**/*.{ts,tsx,mts}`));
  const figures: Figures = {};
  for (const { ruleId, message } of results.flatMap((result) => result.messages)) {
    if (ruleId) add(figures, `${ruleId}: over the limit by`, overBy(message));
  }
  for (const file of filesOf(root).filter((name) => name.endsWith(".css"))) {
    const lines = fs.readFileSync(file, "utf8").split("\n").length;
    add(figures, "style sheets: lines over the limit", Math.max(0, lines - MAX_CSS_LINES));
  }
  return figures;
}

/** Comments that switch a rule or the type checker off. */
function exceptions(root: string): Figures {
  const count = filesOf(root)
    .filter((file) => /\.(ts|tsx|mts)$/.test(file))
    .flatMap(
      (file) =>
        fs.readFileSync(file, "utf8").match(/\/[/*]\s*(eslint-disable|@ts-(ignore|expect-error|nocheck))/g) ?? [],
    );
  return { "comments that switch a check off": count.length };
}

/** Places where a value is given another type without a check. */
function casts(root: string): Figures {
  const count = filesOf(root)
    .filter((file) => /\.(ts|tsx|mts)$/.test(file))
    .flatMap((file) => fs.readFileSync(file, "utf8").match(/\bas unknown as\b/g) ?? []);
  return { "types changed without a check": count.length };
}

/** Lines of the app and its scripts that are written twice. */
function copies(root: string): Figures {
  const report = fs.mkdtempSync(path.join(os.tmpdir(), "gather-copies-"));
  try {
    const folders = ["src", "scripts"].map((folder) => path.join(root, folder));
    execFileSync(process.execPath, [JSCPD, ...folders, "--reporters", "json", "--output", report, "--silent"]);
    const { statistics } = JSON.parse(fs.readFileSync(path.join(report, "jscpd-report.json"), "utf8")) as Copies;
    return { "copied lines": statistics.total.duplicatedLines };
  } finally {
    fs.rmSync(report, { recursive: true, force: true });
  }
}

/** The problems each ESLint rule was told to live with. There are none, and the file that would list them is gone. */
function suppressed(root: string): Figures {
  const file = path.join(root, SUPPRESSIONS);
  const figures: Figures = {};
  if (!fs.existsSync(file)) return figures;
  const byFile = JSON.parse(fs.readFileSync(file, "utf8")) as Suppressions;
  for (const [rule, { count }] of Object.values(byFile).flatMap((rules) => Object.entries(rules)))
    add(figures, `${rule}: places`, count);
  return figures;
}

const measure = async (root: string): Promise<Figures> => ({
  ...(await sizes(root)),
  ...exceptions(root),
  ...casts(root),
  ...copies(root),
  ...suppressed(root),
});

/** Runs something on the files of a commit, in a folder that is gone afterwards. */
async function withFilesOf<T>(commit: string, run: (root: string) => Promise<T>): Promise<T> {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gather-quality-"));
  try {
    const archive = path.join(root, "files.tar");
    execFileSync(GIT, ["archive", "--output", archive, commit]);
    execFileSync(TAR, ["-xf", archive, "-C", root]);
    return await run(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

function verdict(was: number, is: number): string {
  if (is === was) return "";
  return is > was ? "worse" : "better";
}

function report(before: Figures, now: Figures): string[] {
  const names = [...new Set([...Object.keys(before), ...Object.keys(now)])].sort((left, right) =>
    left.localeCompare(right),
  );
  const worse: string[] = [];
  const rows = names.map((name) => {
    const [was, is] = [before[name] ?? 0, now[name] ?? 0];
    if (is > was) worse.push(name);
    return `| ${name} | ${was} | ${is} | ${verdict(was, is)} |`;
  });
  const table = [
    "## Code quality, compared with main",
    "",
    "| Less is better | main | now | |",
    "| --- | ---: | ---: | --- |",
    ...rows,
  ].join("\n");
  console.log(table);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${table}\n`);
  return worse;
}

async function main(base: string): Promise<void> {
  const [before, now] = await withFilesOf(base, (root) => Promise.all([measure(root), measure(process.cwd())]));
  const worse = report(before, now);
  if (worse.length === 0) return;
  console.error(
    `\nWorse than ${base}: ${worse.join("; ")}.\nSplit or simplify what you changed until none of these grew.`,
  );
  process.exitCode = 1;
}

void main(process.argv[2] ?? "origin/main");
