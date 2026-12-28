#!/usr/bin/env python3
"""ZAP's findings as GitHub code scanning alerts (.github/workflows/zap.yml).

    zap-sarif.py <ZAP's JSON report> <output .sarif file>

Code scanning wants a file of the repository for each finding, so each address
is traced to the route or page that answers it. One alert per rule, file,
method and parameter; informational findings are left out. Prints nothing about
the findings: the run's log is public.
"""

import hashlib
import json
import re
import sys
from pathlib import Path
from urllib.parse import unquote, urlsplit

APP = Path("src/app")
# For what no route answers, such as a header missing everywhere.
FALLBACK = "next.config.ts"
# ZAP's risk code: SARIF level, and the score GitHub turns into its severity.
RISKS = {"1": ("note", "3.0"), "2": ("warning", "5.5"), "3": ("error", "8.0")}


def route_patterns():
    """(regex of the addresses, file) for every route and page, fixed parts first."""
    found = []
    for file in [*APP.rglob("route.ts"), *APP.rglob("page.tsx")]:
        parts = [p for p in file.parent.relative_to(APP).parts if not p.startswith("(")]
        pattern = "".join("/[^/]+" if p.startswith("[") else "/" + re.escape(p) for p in parts) or "/"
        found.append((sum(p.startswith("[") for p in parts), pattern, file.as_posix()))
    return [(re.compile(pattern), file) for _, pattern, file in sorted(found)]


def plain(html):
    """ZAP's descriptions are paragraphs of HTML."""
    return re.sub(r"<[^>]+>", "", html.replace("</p>", "\n\n")).strip()


def convert(report):
    patterns = route_patterns()
    rules, results = {}, {}
    for alert in (alert for site in report["site"] for alert in site["alerts"]):
        # Confidence 0 is a false positive (the plan's alertFilter sets it).
        if alert["riskcode"] not in RISKS or alert["confidence"] == "0":
            continue
        level, score = RISKS[alert["riskcode"]]
        rule_id = f"zap/{alert['alertRef']}"
        rules[rule_id] = {
            "id": rule_id,
            "name": alert["alert"],
            "shortDescription": {"text": alert["alert"]},
            "fullDescription": {"text": plain(alert["desc"])[:1000]},
            "help": {"text": f"{plain(alert['solution'])}\n\n{plain(alert['reference'])}".strip() or alert["alert"]},
            "helpUri": f"https://www.zaproxy.org/docs/alerts/{alert['alertRef']}/",
            "defaultConfiguration": {"level": level},
            "properties": {"security-severity": score, "tags": ["security", f"external/cwe/cwe-{alert['cweid']}"]},
        }
        for instance in alert["instances"]:
            path = unquote(urlsplit(instance["uri"]).path)
            file = next((file for pattern, file in patterns if pattern.fullmatch(path)), FALLBACK)
            key = (rule_id, file, instance["method"], instance["param"])
            details = [f"{alert['alert']}: {instance['method']} {path}"]
            details += [f"{label}: {instance[name][:300]}" for label, name in
                        (("Parameter", "param"), ("Attack", "attack"), ("Evidence", "evidence"), ("More", "otherinfo"))
                        if instance.get(name)]
            results.setdefault(key, {
                "ruleId": rule_id,
                "level": level,
                "message": {"text": "\n".join(details)},
                "locations": [{"physicalLocation": {"artifactLocation": {"uri": file}, "region": {"startLine": 1}}}],
                "partialFingerprints": {"zapFinding/v1": hashlib.sha256("|".join(key).encode()).hexdigest()},
            })
    return {
        "$schema": "https://json.schemastore.org/sarif-2.1.0.json",
        "version": "2.1.0",
        "runs": [{
            "tool": {"driver": {"name": "ZAP", "informationUri": "https://www.zaproxy.org", "rules": list(rules.values())}},
            "results": list(results.values()),
        }],
    }


if __name__ == "__main__":
    source, target = map(Path, sys.argv[1:])
    target.write_text(json.dumps(convert(json.loads(source.read_text()))))
