import { waitUntil } from "@vercel/functions";
import { userAgent } from "next/server";
import { z } from "zod";

import { routePattern } from "@/shared/domain/route-pattern";
import { HttpError } from "@/shared/errors";

import { postJson } from "./otlp";
import { scrubMessage, scrubStack } from "./scrub";

/*
 * What happens in people's browsers, for Grafana's Frontend Observability. It
 * is sent in the format of Grafana Faro, but without Faro's own browser SDK:
 * that one writes to the browser's storage and records whole addresses, which
 * here hold RSVP and invite tokens. The pages report to this server
 * (components/Monitoring.tsx), and only what faroPayload() builds goes on.
 */

const ms = z.number().min(0).max(600_000);

export const browserReportSchema = z.strictObject({
  visit: z.string().regex(/^[0-9a-f]{16}$/),
  page: z.string().max(2_000),
  /** A page was opened, from another one or, without `from`, as the first of the visit. */
  view: z.strictObject({ from: z.string().max(2_000).optional() }).optional(),
  vitals: z
    .array(
      z.strictObject({
        name: z.enum(["TTFB", "FCP", "LCP", "INP", "CLS"]),
        value: ms,
        rating: z.enum(["good", "needs-improvement", "poor"]),
      }),
    )
    .max(5)
    .optional(),
  load: z
    .strictObject({
      type: z.enum(["navigate", "reload", "back_forward", "prerender"]),
      dnsLookupTime: ms,
      tcpHandshakeTime: ms,
      requestTime: ms,
      responseTime: ms,
      domProcessingTime: ms,
      ttfb: ms,
      pageLoadTime: ms,
      duration: ms,
    })
    .optional(),
  errors: z
    .array(z.strictObject({ name: z.string().max(100), message: z.string().max(5_000), stack: z.string().max(20_000) }))
    .max(5)
    .optional(),
});
export type BrowserReport = z.input<typeof browserReportSchema>;

/** The address the app's data goes to, from Grafana's Frontend Observability. */
const faroUrl = () => process.env.GRAFANA_FARO_URL?.trim() ?? "";

export const browserMonitoringOn = (): boolean => faroUrl() !== "";

/**
 * Anyone can call this, so each server passes on only so many a minute: a flood
 * must not use up Grafana's free allowance. Far above what real visits need.
 */
const MAX_PER_MINUTE = 300;
let minute = 0;
let passed = 0;

function assertNotFlooded(): void {
  const now = Math.floor(Date.now() / 60_000);
  if (now !== minute) [minute, passed] = [now, 0];
  if (++passed > MAX_PER_MINUTE) throw new HttpError(429, "Too many reports");
}

/** "at save (/_next/a.js:1:2)" or Safari's "save@/_next/a.js:1:2", as Faro's stack frame. */
function frame(line: string) {
  const start = Math.max(line.lastIndexOf(" "), line.lastIndexOf("("), line.lastIndexOf("@")) + 1;
  const place = line.slice(start).replace(")", "").split(":");
  const [lineno, colno] = place.slice(-2).map(Number);
  if (place.length < 3 || !Number.isInteger(lineno) || !Number.isInteger(colno))
    return { function: "?", filename: line, lineno: 0, colno: 0 };
  const name = line.slice(0, Math.max(start - 1, 0)).trim();
  return {
    function: (name.startsWith("at ") ? name.slice(3) : name === "at" ? "" : name) || "?",
    filename: place.slice(0, -2).join(":"),
    lineno,
    colno,
  };
}

const texts = (values: Record<string, string | number>) =>
  Object.fromEntries(Object.entries(values).map(([key, value]) => [key, String(value)]));

function faroPayload(
  request: Request,
  { visit, page, view, vitals = [], load, errors = [] }: z.output<typeof browserReportSchema>,
) {
  const timestamp = new Date().toISOString();
  const { origin } = new URL(request.url);
  const address = (path: string) => origin + routePattern(path);
  const { browser, os, device } = userAgent(request);
  const event = (name: string, attributes: Record<string, string> = {}) => ({
    name,
    domain: "browser",
    timestamp,
    attributes,
  });

  const events = [];
  if (view) {
    events.push(
      view.from === undefined
        ? event("session_start")
        : event("faro.navigation", { fromUrl: address(view.from), toUrl: address(page), sameDocument: "true" }),
    );
  }
  if (load) events.push(event("faro.performance.navigation", { name: address(page), ...texts(load) }));

  return {
    meta: {
      // Grafana refuses data without it: the SDK version whose format this is.
      sdk: { name: "gather", version: "2.18.0" },
      app: {
        name: "gather-web",
        version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7),
        environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
      },
      session: { id: visit },
      page: { id: routePattern(page), url: address(page) },
      // Only these: the whole user agent says more about a person than is needed.
      browser: {
        name: browser.name,
        version: browser.major,
        os: os.name,
        mobile: device.type === "mobile" || device.type === "tablet",
      },
    },
    events,
    measurements: vitals.map(({ name, value, rating }) => ({
      type: "web-vitals",
      timestamp,
      values: { [name.toLowerCase()]: value },
      context: { rating },
    })),
    exceptions: errors.map(({ name, message, stack }) => ({
      type: scrubMessage(name),
      value: scrubMessage(message),
      timestamp,
      stacktrace: { frames: scrubStack(stack).split("\n").filter(Boolean).map(frame) },
    })),
  };
}

export function passOnReport(request: Request, report: z.output<typeof browserReportSchema>): void {
  if (!browserMonitoringOn() || userAgent(request).isBot) return;
  assertNotFlooded();
  waitUntil(postJson(faroUrl(), faroPayload(request, report), { "x-faro-session-id": report.visit }));
}
