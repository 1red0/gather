#!/usr/bin/env python3
"""Markdown test report for a release's notes (.github/workflows/release-report.yml).

    test-report.py <reports dir> <CI run URL> [SonarQube status JSON file]

<reports dir> holds the CI run's artifacts as `gh run download` writes them:
test-report-sqlite/ and test-report-postgres/ (Vitest: junit.xml and
coverage/coverage-summary.json) and e2e-report/ (Playwright: junit.xml).
A missing artifact shows as "no report". Prints the Markdown to stdout.
"""

import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

MARKER = "<!-- test-report -->"

SUITES = [
    ("Unit and API tests (SQLite)", "test-report-sqlite"),
    ("Unit and API tests (PostgreSQL)", "test-report-postgres"),
    ("End-to-end tests (Playwright)", "e2e-report"),
]

GATE = {"OK": "✅ Passed", "ERROR": "❌ Failed", "WARN": "⚠️ Warning", "NONE": "➖ Not computed"}

CONDITIONS = {
    "new_reliability_rating": "Reliability rating (new code)",
    "new_security_rating": "Security rating (new code)",
    "new_maintainability_rating": "Maintainability rating (new code)",
    "new_coverage": "Coverage (new code)",
    "new_duplicated_lines_density": "Duplicated lines (new code)",
    "new_security_hotspots_reviewed": "Security hotspots reviewed (new code)",
}

RATINGS = {"1": "A", "2": "B", "3": "C", "4": "D", "5": "E"}


def junit_counts(path: Path) -> dict | None:
    """Totals from a JUnit file, summed over its test suites."""
    if not path.is_file():
        return None
    root = ET.parse(path).getroot()
    suites = [root] if root.tag == "testsuite" else root.findall("testsuite")
    total = {"tests": 0, "failures": 0, "errors": 0, "skipped": 0, "time": 0.0}
    for suite in suites:
        for key in ("tests", "failures", "errors", "skipped"):
            total[key] += int(suite.get(key, 0) or 0)
        total["time"] += float(suite.get("time", 0) or 0)
    return total


def duration(seconds: float) -> str:
    minutes, seconds = divmod(round(seconds), 60)
    return f"{minutes}m {seconds}s" if minutes else f"{seconds}s"


def tests_table(reports: Path) -> list[str]:
    lines = [
        "| Suite | Result | Passed | Failed | Skipped | Time |",
        "| --- | --- | ---: | ---: | ---: | ---: |",
    ]
    for name, artifact in SUITES:
        counts = junit_counts(reports / artifact / "junit.xml")
        if counts is None:
            lines.append(f"| {name} | ➖ No report | | | | |")
            continue
        failed = counts["failures"] + counts["errors"]
        passed = counts["tests"] - failed - counts["skipped"]
        result = "❌ Failed" if failed else "✅ Passed"
        lines.append(
            f"| {name} | {result} | {passed} | {failed} | {counts['skipped']} | {duration(counts['time'])} |"
        )
    return lines


def coverage_table(reports: Path) -> list[str]:
    path = reports / "test-report-sqlite" / "coverage" / "coverage-summary.json"
    if not path.is_file():
        return ["No coverage report."]
    total = json.loads(path.read_text())["total"]
    lines = ["| | Covered | |", "| --- | ---: | ---: |"]
    for key in ("lines", "statements", "functions", "branches"):
        item = total[key]
        lines.append(f"| {key.capitalize()} | {item['pct']}% | {item['covered']} / {item['total']} |")
    return lines


def sonar_section(path: Path | None) -> list[str]:
    if path is None or not path.is_file():
        return ["SonarQube result not available."]
    try:
        status = json.loads(path.read_text())["projectStatus"]
    except (ValueError, KeyError):
        return ["SonarQube result not available."]
    lines = [f"Quality gate: **{GATE.get(status['status'], status['status'])}**", ""]
    conditions = status.get("conditions", [])
    if conditions:
        lines += ["| Condition | Value | Limit |", "| --- | ---: | ---: |"]
        for condition in conditions:
            metric = condition["metricKey"]
            value, limit = condition.get("actualValue", ""), condition.get("errorThreshold", "")
            if metric.endswith("_rating"):
                value, limit = RATINGS.get(value, value), f"{RATINGS.get(limit, limit)} or better"
            elif metric in ("new_coverage", "new_security_hotspots_reviewed"):
                value, limit = f"{value}%", f"at least {limit}%"
            elif metric == "new_duplicated_lines_density":
                value, limit = f"{value}%", f"at most {limit}%"
            mark = "✅" if condition["status"] == "OK" else "❌"
            lines.append(f"| {mark} {CONDITIONS.get(metric, metric)} | {value} | {limit} |")
    return lines


def main() -> None:
    reports, run_url = Path(sys.argv[1]), sys.argv[2]
    sonar = Path(sys.argv[3]) if len(sys.argv) > 3 else None
    out = [
        MARKER,
        "## Test report",
        "",
        f"From the [CI run]({run_url}) on this release's commit.",
        "",
        *tests_table(reports),
        "",
        "### Unit test coverage (server and helpers)",
        "",
        *coverage_table(reports),
        "",
        "### SonarQube Cloud",
        "",
        *sonar_section(sonar),
        "",
        "The full reports (HTML test reports, coverage, Playwright traces) are attached below as zip files.",
    ]
    print("\n".join(out))


if __name__ == "__main__":
    main()
