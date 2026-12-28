#!/usr/bin/env python3
"""The test report site on GitHub Pages (the pages job in .github/workflows/ci.yml).

    report-site.py <reports dir> <commit SHA> <CI run URL> <output dir>

Copies the HTML reports out of <reports dir>, which is laid out as
test-report.py describes, and writes an index page with each suite's result
and the coverage. A suite whose artifact is missing shows as "No report".
"""

import importlib.util
import json
import shutil
import sys
from datetime import datetime, timezone
from html import escape
from pathlib import Path

spec = importlib.util.spec_from_file_location("test_report", Path(__file__).with_name("test-report.py"))
test_report = importlib.util.module_from_spec(spec)
spec.loader.exec_module(test_report)

# Where each artifact keeps its HTML report, and the site's folder for it. The
# Vitest reports carry their own copy of the coverage report, in coverage/.
REPORTS = {
    "test-report-sqlite": ("html", "sqlite"),
    "test-report-postgres": ("html", "postgres"),
    "e2e-report": ("report", "e2e"),
}
COVERAGE = "sqlite/coverage"

# No colours of its own: the browser's, in its light or dark theme.
PAGE = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Gather test reports</title>
<style>
:root {{ color-scheme: light dark; font: 1rem/1.5 system-ui, sans-serif; }}
body {{ max-width: 44rem; margin: 0 auto; padding: 2rem 1rem; }}
div {{ overflow-x: auto; }}
table {{ width: 100%; border-collapse: collapse; }}
th, td {{ padding: .6rem .5rem; border-bottom: 1px solid; text-align: left; }}
</style>
</head>
<body>
<h1>Gather test reports</h1>
<p>Commit <a href="{repo}/commit/{sha}">{short}</a> on main,
<a href="{run}">CI run</a>, published {when} UTC.</p>
<h2>Tests</h2>
<div><table>
<tr><th>Suite</th><th>Result</th><th>Passed</th><th>Failed</th><th>Skipped</th><th>Time</th></tr>
{suites}
</table></div>
<h2>Unit test coverage (server and helpers)</h2>
{coverage}
<p>Each release keeps its own reports as zip files on the
<a href="{repo}/releases">releases page</a>.</p>
</body>
</html>
"""


def row(*cells: object) -> str:
    return "<tr>" + "".join(f"<td>{cell}</td>" for cell in cells) + "</tr>"


def suite_row(name: str, artifact: str, reports: Path, site: Path) -> str:
    source, folder = REPORTS[artifact]
    label = escape(name)
    if (reports / artifact / source / "index.html").is_file():
        shutil.copytree(reports / artifact / source, site / folder)
        label = f'<a href="{folder}/">{label}</a>'
    counts = test_report.junit_counts(reports / artifact / "junit.xml")
    if counts is None:
        return row(label, "➖ No report", "", "", "", "")
    failed = counts["failures"] + counts["errors"]
    passed = counts["tests"] - failed - counts["skipped"]
    result = "❌ Failed" if failed else "✅ Passed"
    return row(label, result, passed, failed, counts["skipped"], test_report.duration(counts["time"]))


def coverage(reports: Path, site: Path) -> str:
    path = reports / "test-report-sqlite" / "coverage" / "coverage-summary.json"
    if not path.is_file():
        return "<p>No coverage report.</p>"
    total = json.loads(path.read_text())["total"]
    rows = [
        row(key.capitalize(), f"{total[key]['pct']}%", f"{total[key]['covered']} / {total[key]['total']}")
        for key in ("lines", "statements", "functions", "branches")
    ]
    table = "<div><table>\n<tr><th></th><th>Covered</th><th></th></tr>\n" + "\n".join(rows) + "\n</table></div>"
    if (site / COVERAGE / "index.html").is_file():
        table += f'\n<p><a href="{COVERAGE}/">Full coverage report, file by file</a></p>'
    return table


def main() -> None:
    reports, sha, run_url, site = Path(sys.argv[1]), sys.argv[2], sys.argv[3], Path(sys.argv[4])
    site.mkdir(parents=True)
    suites = [suite_row(name, artifact, reports, site) for name, artifact in test_report.SUITES]
    page = PAGE.format(
        repo=escape(run_url.split("/actions/")[0]),
        sha=escape(sha),
        short=escape(sha[:7]),
        run=escape(run_url),
        when=datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M"),
        suites="\n".join(suites),
        coverage=coverage(reports, site),
    )
    (site / "index.html").write_text(page, encoding="utf-8")


if __name__ == "__main__":
    main()
