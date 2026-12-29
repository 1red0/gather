/**
 * Sends log lines and traces to Grafana Cloud, in OpenTelemetry's JSON format
 * (https://opentelemetry.io/docs/specs/otlp/#otlphttp). Written out instead of
 * using the OpenTelemetry SDK because that records whole addresses, and here
 * those hold RSVP and invite tokens: only what is put in a Line or Span leaves.
 */

export type Attributes = Record<string, string | number | boolean | null | undefined>;

export interface Line {
  at: number;
  level: "INFO" | "WARN" | "ERROR";
  text: string;
  attributes: Attributes;
  traceId?: string;
  spanId?: string;
}

export interface Span {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  name: string;
  kind: "server" | "client";
  start: number;
  ms: number;
  failed: boolean;
  attributes: Attributes;
}

const SEVERITY = { INFO: 9, WARN: 13, ERROR: 17 } as const;
const KIND = { server: 2, client: 3 } as const;
const TIMEOUT_MS = 5_000;

/** Not the standard OTEL_* names: Vercel's own tracing reads those, and would send whole addresses along. */
function settings(env: NodeJS.ProcessEnv = process.env) {
  const endpoint = env.GRAFANA_OTLP_ENDPOINT?.trim().replace(/\/$/, "");
  const user = env.GRAFANA_OTLP_USER?.trim();
  const token = env.GRAFANA_OTLP_TOKEN?.trim();
  return endpoint && user && token
    ? { endpoint, authorization: `Basic ${Buffer.from(`${user}:${token}`).toString("base64")}` }
    : null;
}

export const monitoringOn = (): boolean => settings() !== null;

/** Milliseconds as OTLP's nanoseconds, which don't fit in a JavaScript number. */
const nanos = (ms: number) => `${Math.round(ms * 1000)}000`;

function value(of: string | number | boolean) {
  if (typeof of === "boolean") return { boolValue: of };
  if (typeof of === "string") return { stringValue: of };
  return Number.isInteger(of) ? { intValue: String(of) } : { doubleValue: of };
}

const attributeList = (attributes: Attributes) =>
  Object.entries(attributes).flatMap(([key, each]) =>
    each === null || each === undefined ? [] : [{ key, value: value(each) }],
  );

const scope = { name: "gather" };

const resource = () => ({
  attributes: attributeList({
    "service.name": "gather",
    "service.version": process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7),
    "deployment.environment.name": process.env.VERCEL_ENV ?? process.env.NODE_ENV,
  }),
});

const logRecord = ({ at, level, text, attributes, traceId, spanId }: Line) => ({
  timeUnixNano: nanos(at),
  observedTimeUnixNano: nanos(at),
  severityNumber: SEVERITY[level],
  severityText: level,
  body: { stringValue: text },
  attributes: attributeList(attributes),
  ...(traceId && { traceId, spanId }),
});

const spanRecord = ({ traceId, spanId, parentSpanId, name, kind, start, ms, failed, attributes }: Span) => ({
  traceId,
  spanId,
  ...(parentSpanId && { parentSpanId }),
  name,
  kind: KIND[kind],
  startTimeUnixNano: nanos(start),
  endTimeUnixNano: nanos(start + ms),
  attributes: attributeList(attributes),
  status: failed ? { code: 2 } : {},
});

let warned = false;

/** Says once per server that Grafana can't be reached; never through reportError(), which would come back here. */
function warn(problem: string): void {
  if (warned) return;
  warned = true;
  console.warn(`Monitoring data could not be sent to Grafana: ${problem}`);
}

/** Never throws: the app works the same when Grafana doesn't. */
export async function postJson(url: string, body: unknown, headers: Record<string, string>): Promise<void> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) warn(`HTTP ${response.status} from ${new URL(url).host}`);
  } catch (error) {
    warn(String(error));
  }
}

async function post(path: string, body: unknown): Promise<void> {
  const to = settings();
  if (to) await postJson(`${to.endpoint}${path}`, body, { Authorization: to.authorization });
}

export async function send(lines: Line[], spans: Span[] = []): Promise<void> {
  await Promise.all([
    lines.length > 0 &&
      post("/v1/logs", {
        resourceLogs: [{ resource: resource(), scopeLogs: [{ scope, logRecords: lines.map(logRecord) }] }],
      }),
    spans.length > 0 &&
      post("/v1/traces", {
        resourceSpans: [{ resource: resource(), scopeSpans: [{ scope, spans: spans.map(spanRecord) }] }],
      }),
  ]);
}
