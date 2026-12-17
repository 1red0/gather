"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

import { redactUrl } from "@/lib/client/analytics";

/**
 * Vercel Web Analytics (visits) and Speed Insights (real page-load times).
 * Both only send data on a Vercel deployment where they are turned on in the
 * project's dashboard; RSVP tokens never leave the page (see redactUrl).
 */
export function VercelInsights() {
  return (
    <>
      <Analytics beforeSend={(event) => ({ ...event, url: redactUrl(event.url) })} />
      <SpeedInsights beforeSend={(event) => ({ ...event, url: redactUrl(event.url) })} />
    </>
  );
}
