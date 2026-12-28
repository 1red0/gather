"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

import { redactUrl } from "@/lib/client/analytics";
import { previewFrame } from "@/lib/client/preview";

/**
 * Vercel Web Analytics (visits) and Speed Insights (real page-load times).
 * Both only send data on a Vercel deployment where they are turned on in the
 * project's dashboard; RSVP tokens never leave the page (see redactUrl).
 * The demo's screens shown on the home page don't count as visits.
 */
export function VercelInsights() {
  return (
    <>
      <Analytics beforeSend={(event) => (previewFrame() ? null : { ...event, url: redactUrl(event.url) })} />
      <SpeedInsights beforeSend={(event) => (previewFrame() ? null : { ...event, url: redactUrl(event.url) })} />
    </>
  );
}
