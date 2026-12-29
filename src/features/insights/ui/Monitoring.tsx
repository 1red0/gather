"use client";

import { usePathname } from "next/navigation";
import { useReportWebVitals } from "next/web-vitals";
import { useEffect } from "react";

import { previewFrame } from "@/shared/client/preview";
import type { BrowserReport } from "@/shared/monitoring/browser-reports";

type Vital = NonNullable<BrowserReport["vitals"]>[number];
const VITALS = ["TTFB", "FCP", "LCP", "INP", "CLS"] as const;
const MAX_ERRORS = 5;

/**
 * Ties together what happens between opening the app and closing or reloading
 * it. Kept in memory only: nothing is stored in the visitor's browser, so the
 * same person coming back can't be recognised.
 */
let visit = "";
let shown: string | undefined;

const vitals = new Map<string, Vital>();

function noteVital({ name, value, rating }: { name: string; value: number; rating?: Vital["rating"] }): void {
  const vital = VITALS.find((each) => each === name);
  if (vital && rating) vitals.set(vital, { name: vital, value, rating });
}

/** The server takes the names, tokens and the like out before anything goes to Grafana (lib/monitoring/scrub.ts). */
function report(content: Omit<BrowserReport, "visit" | "page">, page = window.location.pathname): void {
  // A screen shown on the home page is no visit; an error in it still counts.
  if (previewFrame() && !content.errors) return;
  // randomUUID() is missing on plain http.
  visit ||= Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
  navigator.sendBeacon(
    "/api/monitoring",
    new Blob([JSON.stringify({ visit, page, ...content })], { type: "application/json" }),
  );
}

/** Where the time went while the page loaded, under Faro's names. */
function loadTimes(): BrowserReport["load"] {
  const [entry] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
  // Left before it had loaded.
  if (!entry?.loadEventEnd) return undefined;
  const between = (from: number, to: number) => Math.max(0, Math.round(to - from));
  return {
    type: entry.type,
    dnsLookupTime: between(entry.domainLookupStart, entry.domainLookupEnd),
    tcpHandshakeTime: between(entry.connectStart, entry.connectEnd),
    requestTime: between(entry.requestStart, entry.responseStart),
    responseTime: between(entry.responseStart, entry.responseEnd),
    domProcessingTime: between(entry.domInteractive, entry.domComplete),
    ttfb: between(0, entry.responseStart),
    pageLoadTime: between(entry.fetchStart, entry.domComplete),
    duration: between(0, entry.duration),
  };
}

/** Tells the server which pages a visit opens, how fast the first one loaded, once it is left, and about errors. Shown only when Faro is set up. */
export function Monitoring() {
  useReportWebVitals(noteVital);
  const pathname = usePathname();

  useEffect(() => {
    if (shown === pathname) return;
    report({ view: { from: shown } }, pathname);
    shown = pathname;
  }, [pathname]);

  useEffect(() => {
    // The address may change without a page load; the times are the first one's.
    const page = window.location.pathname;
    let reported = 0;

    const onError = (error: unknown) => {
      // Without a stack it comes from another site's script; browser extensions fail in here too.
      if (!(error instanceof Error) || !error.stack || error.stack.includes("-extension://") || reported >= MAX_ERRORS)
        return;
      reported += 1;
      report({
        errors: [
          {
            name: error.name.slice(0, 100),
            message: error.message.slice(0, 5_000),
            stack: error.stack.slice(0, 20_000),
          },
        ],
      });
    };
    const onErrorEvent = (event: ErrorEvent) => onError(event.error);
    const onRejection = (event: PromiseRejectionEvent) => onError(event.reason);
    // The last moment a phone's browser is sure to give a page.
    const onHide = () => {
      if (document.visibilityState !== "hidden") return;
      document.removeEventListener("visibilitychange", onHide);
      report({ vitals: [...vitals.values()], load: loadTimes() }, page);
    };

    window.addEventListener("error", onErrorEvent);
    window.addEventListener("unhandledrejection", onRejection);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("error", onErrorEvent);
      window.removeEventListener("unhandledrejection", onRejection);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, []);

  return null;
}
