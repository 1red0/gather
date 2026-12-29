/**
 * The test report site on GitHub Pages (the pages job in
 * .github/workflows/ci.yml): the HTML reports, and an index page with each
 * suite's result and the coverage.
 */
import fs from "node:fs";
import path from "node:path";

import { COVERAGE_TITLE, readCoverage, readSuite, SQLITE_COVERAGE, SUITE_HEADINGS, SUITES } from "./reports.ts";

export interface Build {
  repoUrl: string;
  runUrl: string;
  sha: string;
  when: Date;
}

// No colours of its own: the browser's, in its light or dark theme.
const STYLE = `:root { color-scheme: light dark; font: 1rem/1.5 system-ui, sans-serif; }
body { max-width: 44rem; margin: 0 auto; padding: 2rem 1rem; }
div { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; }
th, td { padding: .6rem .5rem; border-bottom: 1px solid; text-align: left; }`;

const escape = (text: string): string =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const link = (href: string, html: string): string => `<a href="${escape(href)}">${html}</a>`;
const row = (cells: readonly string[], tag = "td"): string =>
  `<tr>${cells.map((cell) => `<${tag}>${cell}</${tag}>`).join("")}</tr>`;
const table = (headings: readonly string[], rows: ReadonlyArray<readonly string[]>): string =>
  `<div><table>\n${[row(headings, "th"), ...rows.map((cells) => row(cells))].join("\n")}\n</table></div>`;

/** Copies a suite's HTML report into the site; its name links to it when there is one. */
function suiteRow(reports: string, site: string, { name, artifact, html }: (typeof SUITES)[number]): string[] {
  const report = path.join(reports, artifact, html);
  const hasReport = fs.existsSync(path.join(report, "index.html"));
  if (hasReport) fs.cpSync(report, path.join(site, artifact), { recursive: true });
  return [hasReport ? link(`${artifact}/`, escape(name)) : escape(name), ...readSuite(reports, artifact)];
}

function coverageSection(reports: string, site: string): string {
  const folder = path.join(reports, SQLITE_COVERAGE);
  const coverage = readCoverage(folder);
  if (!coverage) return "<p>No coverage report.</p>";
  fs.cpSync(folder, path.join(site, "coverage"), { recursive: true });
  return `${table(["", "Covered", ""], coverage)}\n<p>${link("coverage/", "Full coverage report, file by file")}</p>`;
}

const page = (build: Build, suites: string, coverage: string): string => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Gather test reports</title>
<style>
${STYLE}
</style>
</head>
<body>
<h1>Gather test reports</h1>
<p>Commit ${link(`${build.repoUrl}/commit/${build.sha}`, escape(build.sha.slice(0, 7)))} on main,
${link(build.runUrl, "CI run")}, published ${build.when.toISOString().slice(0, 16).replace("T", " ")} UTC.</p>
<h2>Tests</h2>
${suites}
<h2>${COVERAGE_TITLE}</h2>
${coverage}
<p>Each release keeps its own reports as zip files on the
${link(`${build.repoUrl}/releases`, "releases page")}.</p>
</body>
</html>
`;

/** Writes the site into a new folder. */
export function reportSite(reports: string, site: string, build: Build): void {
  fs.mkdirSync(site, { recursive: true });
  const suites = table(
    SUITE_HEADINGS,
    SUITES.map((suite) => suiteRow(reports, site, suite)),
  );
  fs.writeFileSync(path.join(site, "index.html"), page(build, suites, coverageSection(reports, site)));
}
