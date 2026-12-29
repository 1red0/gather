import { AsyncLocalStorage } from "node:async_hooks";
import { randomBytes } from "node:crypto";

import { waitUntil } from "@vercel/functions";
import type { LogEvent } from "kysely";
import { headers } from "next/headers";

import { currentActor } from "./actor";
import { ROUTE_HEADER } from "@/shared/domain/route-pattern";
import { shared } from "./process-wide";

import { monitoringOn, send, type Attributes, type Line, type Span } from "@/shared/monitoring/otlp";
import { scrubMessage, scrubStack } from "@/shared/monitoring/scrub";

/*
 * What the server tells Grafana: one line and one trace for each API request,
 * with its database queries, and a line for each error. A wedding appears as
 * its id. Names, emails, phone numbers, the values in a query and links stay
 * here (see scrub.ts and domain/route-pattern.ts).
 */

/** Enough to see that a request asks the database in a loop. */
const MAX_QUERIES = 100;
const MAX_SQL = 1_000;

interface Watch {
  start: number;
  traceId: string;
  spanId: string;
  queries: Span[];
  queryCount: number;
  queryMs: number;
  errors: Line[];
  eventId?: number | undefined;
  sent: boolean;
}

const watching = shared("watching", () => new AsyncLocalStorage<Watch>());
let firstRequest = true;

const id = (bytes: number) => randomBytes(bytes).toString("hex");

/** `select guests`, from the SQL. */
function queryName(sql: string): string {
  const verb = /^\s*(\w+)/.exec(sql)?.[1]?.toLowerCase() ?? "query";
  const table = /\b(?:from|into|update)\s+["`]?(\w+)/i.exec(sql)?.[1];
  return table ? `${verb} ${table}` : verb;
}

/** Kysely's logger: adds a query to the request that made it. The SQL has placeholders where the values go. */
export function noteQuery(event: LogEvent): void {
  const watch = watching.getStore();
  if (!watch || watch.sent) return;
  watch.eventId ??= currentActor().eventId;
  watch.queryCount += 1;
  watch.queryMs += event.queryDurationMillis;
  if (watch.queries.length >= MAX_QUERIES) return;
  watch.queries.push({
    traceId: watch.traceId,
    spanId: id(8),
    parentSpanId: watch.spanId,
    name: queryName(event.query.sql),
    kind: "client",
    start: Date.now() - event.queryDurationMillis,
    ms: event.queryDurationMillis,
    failed: event.level === "error",
    attributes: { "db.query.text": event.query.sql.slice(0, MAX_SQL) },
  });
}

function errorLine(what: string, error: unknown): Line {
  const { name, code, message, stack, cause } = (
    typeof error === "object" && error !== null ? error : { message: String(error) }
  ) as Partial<Error> & { code?: unknown };
  const reason = cause instanceof Error ? ` (${cause.name}: ${scrubMessage(cause.message)})` : "";
  return {
    at: Date.now(),
    level: "ERROR",
    text: `${what}: ${name ?? "Error"}: ${scrubMessage(message ?? "")}${reason}`,
    attributes: {
      kind: "error",
      error_type: name,
      error_code: typeof code === "string" ? code : undefined,
      stack: stack && scrubStack(stack),
    },
  };
}

/** Logs that a service the app can do without didn't answer. Not an error of ours, so it isn't sent to Grafana. */
export function reportOutage(what: string, error: unknown): void {
  console.warn(`${what}: ${String(error)}`);
}

/** Logs an error nobody expected, here and in Grafana. Use it on the server instead of console.error(). */
export function reportError(what: string, error: unknown): void {
  console.error(`${what}:`, error);
  if (!monitoringOn()) return;
  const line = errorLine(what, error);
  const watch = watching.getStore();
  if (watch) Object.assign(line, { traceId: watch.traceId, spanId: watch.spanId });
  // Work that goes on after its request was answered sends its own.
  if (watch && !watch.sent) watch.errors.push(line);
  else waitUntil(send([line]));
}

/** Runs what answers a request, and tells Grafana how it went once it is answered. */
export async function watched(answer: () => Promise<Response>): Promise<Response> {
  if (!monitoringOn()) return answer();
  const watch: Watch = {
    start: Date.now(),
    traceId: id(16),
    spanId: id(8),
    queries: [],
    queryCount: 0,
    queryMs: 0,
    errors: [],
    sent: false,
  };
  const started = performance.now();
  const response = await watching.run(watch, answer);
  const ms = performance.now() - started;
  // Set by proxy.ts, which every request passes through first.
  const route = (await headers()).get(ROUTE_HEADER) ?? "unknown";
  watch.sent = true;
  waitUntil(send(...summary(watch, route, response.status, ms)));
  return response;
}

const round = (ms: number) => Math.round(ms * 10) / 10;

function levelOf(status: number): Line["level"] {
  if (status >= 500) return "ERROR";
  return status >= 400 ? "WARN" : "INFO";
}

function summary(watch: Watch, name: string, status: number, ms: number): [Line[], Span[]] {
  const { traceId, spanId, eventId, start } = watch;
  const [method, route = name] = name.split(" ");
  const common: Attributes = { wedding: eventId, first_request: firstRequest };
  firstRequest = false;
  const line: Line = {
    at: start + ms,
    level: levelOf(status),
    text: `${name} ${status} in ${Math.round(ms)} ms`,
    attributes: {
      kind: "request",
      method,
      route,
      status,
      duration_ms: round(ms),
      db_ms: round(watch.queryMs),
      db_queries: watch.queryCount,
      ...common,
    },
    traceId,
    spanId,
  };
  const span: Span = {
    traceId,
    spanId,
    name,
    kind: "server",
    start,
    ms,
    failed: status >= 500,
    attributes: { "http.request.method": method, "http.route": route, "http.response.status_code": status, ...common },
  };
  const errors = watch.errors.map((error) => ({
    ...error,
    attributes: { ...error.attributes, route, wedding: eventId },
  }));
  return [
    [line, ...errors],
    [span, ...watch.queries],
  ];
}
