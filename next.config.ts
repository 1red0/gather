import type { NextConfig } from "next";

import { PLAIN_HTTP } from "./src/lib/plain-http";

const isDev = process.env.NODE_ENV === "development";

/*
 * Browser security headers for every response. The CSP has no nonces (see
 * node_modules/next/dist/docs/app/guides/content-security-policy.md), so
 * inline scripts stay allowed; it still blocks framing, plugins, foreign
 * scripts and connections other than the exchange-rate API. vercel.live is
 * the Vercel toolbar on preview deployments.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  // In development the analytics scripts come from va.vercel-scripts.com (debug
  // builds that send nothing); on Vercel they are served from /_vercel/.
  `script-src 'self' 'unsafe-inline' https://vercel.live${isDev ? " 'unsafe-eval' https://va.vercel-scripts.com" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data: https://vercel.live https://vercel.com",
  "font-src 'self' data: https://vercel.live",
  "connect-src 'self' https://api.frankfurter.dev https://vercel.live wss://ws-us3.pusher.com",
  "frame-src https://vercel.live",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev || PLAIN_HTTP ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  // RSVP links carry their token in the URL: never send it to other sites.
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  ...(PLAIN_HTTP ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;
