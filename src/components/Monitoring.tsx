"use client";

import { useReportWebVitals } from "next/web-vitals";
import { useEffect } from "react";

import type { BrowserReport } from "@/lib/monitoring/browser-reports";

const TIMINGS = ["TTFB", "FCP", "LCP", "INP", "CLS"] as const;
const MAX_ERRORS = 5;

const timings: NonNullable<BrowserReport["timings"]> = {};

function noteTiming({ name, value }: { name: string; value: number }): void {
  const timing = TIMINGS.find((each) => each === name);
  if (timing) timings[timing] = value;
}

/** The server takes the names, tokens and the like out (lib/monitoring/scrub.ts). */
function report(content: Omit<BrowserReport, "page">, page = window.location.pathname): void {
  navigator.sendBeacon("/api/monitoring", new Blob([JSON.stringify({ page, ...content })], { type: "application/json" }));
}

/** Tells the server how fast the page loaded, once it is left, and about errors in it. Shown only when monitoring is set up. */
export function Monitoring() {
  useReportWebVitals(noteTiming);

  useEffect(() => {
    // The address may change without a page load; the timings are the first one's.
    const page = window.location.pathname;
    let reported = 0;

    const onError = (error: unknown) => {
      // Without a stack it comes from another site's script; browser extensions fail in here too.
      if (!(error instanceof Error) || !error.stack || error.stack.includes("-extension://") || reported >= MAX_ERRORS) return;
      reported += 1;
      report({ errors: [{ name: error.name.slice(0, 100), message: error.message.slice(0, 5_000), stack: error.stack.slice(0, 20_000) }] });
    };
    const onErrorEvent = (event: ErrorEvent) => onError(event.error);
    const onRejection = (event: PromiseRejectionEvent) => onError(event.reason);
    // The last moment a phone's browser is sure to give a page.
    const onHide = () => {
      if (document.visibilityState !== "hidden") return;
      document.removeEventListener("visibilitychange", onHide);
      report({ timings }, page);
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
