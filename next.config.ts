import type { NextConfig } from "next";

import { PLAIN_HTTP } from "./src/server/plain-http";
import { SITE_URL } from "./src/shared/site";

const isDev = process.env.NODE_ENV === "development";

/*
 * Browser security headers for every response. The CSP has no nonces (see
 * node_modules/next/dist/docs/app/guides/content-security-policy.md), so
 * inline scripts stay allowed; it still blocks framing, plugins, foreign
 * scripts and connections to other sites. vercel.live is the Vercel toolbar on
 * preview deployments.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  // In development the analytics scripts come from va.vercel-scripts.com (debug
  // builds that send nothing); on Vercel they are served from /_vercel/.
  `script-src 'self' 'unsafe-inline' https://vercel.live${isDev ? " 'unsafe-eval' https://va.vercel-scripts.com" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data: https://vercel.live https://vercel.com",
  "font-src 'self' data: https://vercel.live",
  // Receipts go from the browser straight to the Vercel Blob store.
  "connect-src 'self' https://vercel.com/api/blob/ https://vercel.live wss://ws-us3.pusher.com",
  // Converting an iPhone's HEIC photo runs in a worker made from a blob.
  "worker-src 'self' blob:",
  // The home page shows the demo's screens in frames.
  "frame-src 'self' https://vercel.live",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev || PLAIN_HTTP ? [] : ["upgrade-insecure-requests"]),
].join("; ");

/** For the demo, which holds invented data only: this site's own home page may show it in a frame. */
const demoHeaders = [
  {
    key: "Content-Security-Policy",
    value: contentSecurityPolicy.replace("frame-ancestors 'none'", "frame-ancestors 'self'"),
  },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
];

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  // RSVP links carry their token in the URL: never send it to other sites.
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  ...(PLAIN_HTTP ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
];

/*
 * Once the live app has a domain of its own, pages opened on its vercel.app
 * address move there, so that people don't end up signed in on one address and
 * out on the other. RSVP links stay where guests got them, and so do the API
 * (pages still open there call it) and files such as robots.txt.
 */
const leavesVercelAddress = process.env.VERCEL_ENV === "production" && !SITE_URL.endsWith(".vercel.app");

/** Every page, but no private link, no API call and no file. */
const toNewAddress: Awaited<ReturnType<NonNullable<NextConfig["redirects"]>>>[number] = {
  source: "/:path((?!(?:api|rsvp|_next|_vercel)/|.*\\.).*)",
  has: [{ type: "host", value: ".+\\.vercel\\.app" }],
  destination: `${SITE_URL}/:path`,
  permanent: true,
};

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  redirects: () => Promise.resolve(leavesVercelAddress ? [toNewAddress] : []),
  headers: () =>
    Promise.resolve([
      { source: "/(.*)", headers: securityHeaders },
      // The app's service worker: always the one of the last release.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
      // After the rule for every page: the last one wins.
      { source: "/demo/:path*", headers: demoHeaders },
      // Private links and data never belong in a search engine, whatever the answer is (an error too).
      ...["/rsvp/:path*", "/invite/:path*", "/api/:path*"].map((source) => ({
        source,
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      })),
    ]),
};

export default nextConfig;
