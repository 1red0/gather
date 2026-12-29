/**
 * ZAP's findings as GitHub code scanning alerts (.github/workflows/zap.yml).
 *
 * Code scanning wants a file of the repository for each finding, so each
 * address is traced to the route or page that answers it. One alert per rule,
 * file, method and parameter; informational findings are left out. Prints
 * nothing about the findings: the run's log is public.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const APP = "src/app";
/** For what no route answers, such as a header missing everywhere. */
const FALLBACK = "next.config.ts";
/** ZAP's risk code: SARIF's level, and the score GitHub turns into its severity. */
const RISKS = new Map([
  ["1", { level: "note", score: "3.0" }],
  ["2", { level: "warning", score: "5.5" }],
  ["3", { level: "error", score: "8.0" }],
]);
const MAX_DESCRIPTION = 1000;
const MAX_DETAIL = 300;

interface Instance {
  uri: string;
  method: string;
  param: string;
  attack?: string;
  evidence?: string;
  otherinfo?: string;
}
interface Alert {
  alert: string;
  alertRef: string;
  riskcode: string;
  confidence: string;
  cweid: string;
  desc: string;
  solution: string;
  reference: string;
  instances: Instance[];
}
export interface ZapReport {
  site: Array<{ alerts: Alert[] }>;
}

interface Route {
  file: string;
  address: RegExp;
  parameters: number;
}

const isParameter = (part: string): boolean => part.startsWith("[");

/** The addresses a route or page answers, from the folder it is in. */
export function routeOf(file: string): Route {
  const parts = path.posix
    .relative(APP, path.posix.dirname(file))
    .split("/")
    .filter((part) => part !== "" && !part.startsWith("("));
  const pattern =
    parts
      .map((part) => `/${isParameter(part) ? "[^/]+" : part.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)}`)
      .join("") || "/";
  return { file, address: new RegExp(`^${pattern}$`), parameters: parts.filter(isParameter).length };
}

/** Every route and page, those with the fewest parameters first: a fixed address wins over a pattern. */
function routes(): Route[] {
  const files = fs.globSync([`${APP}/**/route.ts`, `${APP}/**/page.tsx`]);
  return files.map((file) => routeOf(file.replaceAll(path.sep, "/"))).sort((a, b) => a.parameters - b.parameters);
}

/** ZAP's descriptions are paragraphs of HTML. */
const plain = (html: string): string => {
  const [start, ...tags] = html.replaceAll("</p>", "\n\n").split("<");
  return [start, ...tags.map((tag) => tag.slice(tag.indexOf(">") + 1))].join("").trim();
};

const ruleId = (alert: Alert): string => `zap/${alert.alertRef}`;

function rule(alert: Alert) {
  const risk = RISKS.get(alert.riskcode);
  return {
    id: ruleId(alert),
    name: alert.alert,
    shortDescription: { text: alert.alert },
    fullDescription: { text: plain(alert.desc).slice(0, MAX_DESCRIPTION) },
    help: { text: `${plain(alert.solution)}\n\n${plain(alert.reference)}`.trim() || alert.alert },
    helpUri: `https://www.zaproxy.org/docs/alerts/${alert.alertRef}/`,
    defaultConfiguration: { level: risk?.level },
    properties: { "security-severity": risk?.score, tags: ["security", `external/cwe/cwe-${alert.cweid}`] },
  };
}

function result(alert: Alert, instance: Instance, known: Route[]) {
  const address = decodeURIComponent(new URL(instance.uri).pathname);
  const file = known.find((route) => route.address.test(address))?.file ?? FALLBACK;
  const details = [
    ["Parameter", instance.param],
    ["Attack", instance.attack],
    ["Evidence", instance.evidence],
    ["More", instance.otherinfo],
  ].flatMap(([label, value]) => (value ? [`${label}: ${value.slice(0, MAX_DETAIL)}`] : []));
  const key = [ruleId(alert), file, instance.method, instance.param].join("|");
  return {
    ruleId: ruleId(alert),
    level: RISKS.get(alert.riskcode)?.level,
    message: { text: [`${alert.alert}: ${instance.method} ${address}`, ...details].join("\n") },
    locations: [{ physicalLocation: { artifactLocation: { uri: file }, region: { startLine: 1 } } }],
    partialFingerprints: { "zapFinding/v1": createHash("sha256").update(key).digest("hex") },
  };
}

/** The first of the items that share a key. */
const firstOfEach = <Item>(items: Item[], key: (item: Item) => string): Item[] =>
  [...Map.groupBy(items, key).values()].flatMap((alike) => alike.slice(0, 1));

export function toSarif(report: ZapReport, known: Route[]) {
  // Confidence 0 is a false positive (the plan's alertFilter sets it).
  const alerts = report.site
    .flatMap(({ alerts: found }) => found)
    .filter((alert) => RISKS.has(alert.riskcode) && alert.confidence !== "0");
  const results = alerts.flatMap((alert) => alert.instances.map((instance) => result(alert, instance, known)));
  const driver = {
    name: "ZAP",
    informationUri: "https://www.zaproxy.org",
    rules: firstOfEach(alerts.map(rule), ({ id }) => id),
  };
  return {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [{ tool: { driver }, results: firstOfEach(results, (found) => found.partialFingerprints["zapFinding/v1"]) }],
  };
}

export function zapSarif(source: string, target: string): void {
  const report = JSON.parse(fs.readFileSync(source, "utf8")) as ZapReport;
  fs.writeFileSync(target, JSON.stringify(toSarif(report, routes())));
}
