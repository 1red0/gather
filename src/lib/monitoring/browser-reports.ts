import { waitUntil } from "@vercel/functions";
import { z } from "zod";

import { routePattern } from "@/lib/domain/route-pattern";
import { HttpError } from "@/lib/errors";

import { monitoringOn, send, type Line } from "./otlp";
import { scrubMessage, scrubStack } from "./scrub";

const ms = z.number().min(0).max(600_000).optional();

/** What components/Monitoring.tsx sends: how fast a page loaded, or errors in it. */
export const browserReportSchema = z.strictObject({
  page: z.string().max(2_000),
  timings: z.strictObject({ TTFB: ms, FCP: ms, LCP: ms, INP: ms, CLS: z.number().min(0).max(1_000).optional() }).optional(),
  errors: z.array(z.strictObject({ name: z.string().max(100), message: z.string().max(5_000), stack: z.string().max(20_000) })).max(5).optional(),
});
export type BrowserReport = z.input<typeof browserReportSchema>;

/**
 * Anyone can call this, so each server passes on only so many a minute: a flood
 * must not use up Grafana's free allowance. Far above what real visits need.
 */
const MAX_PER_MINUTE = 120;
let minute = 0;
let passed = 0;

function assertNotFlooded(): void {
  const now = Math.floor(Date.now() / 60_000);
  if (now !== minute) [minute, passed] = [now, 0];
  if (++passed > MAX_PER_MINUTE) throw new HttpError(429, "Too many reports");
}

export function passOnReport({ page, timings, errors = [] }: z.output<typeof browserReportSchema>): void {
  if (!monitoringOn()) return;
  assertNotFlooded();
  const at = Date.now();
  const route = routePattern(page);
  const lines: Line[] = errors.map(({ name, message, stack }) => ({
    at,
    level: "ERROR",
    text: `Error on ${route}: ${scrubMessage(name)}: ${scrubMessage(message)}`,
    attributes: { kind: "browser_error", route, error_type: scrubMessage(name), stack: scrubStack(stack) },
  }));
  if (timings) {
    lines.push({
      at,
      level: "INFO",
      text: `Loaded ${route}`,
      attributes: { kind: "page", route, ttfb_ms: timings.TTFB, fcp_ms: timings.FCP, lcp_ms: timings.LCP, inp_ms: timings.INP, cls: timings.CLS },
    });
  }
  waitUntil(send(lines));
}
