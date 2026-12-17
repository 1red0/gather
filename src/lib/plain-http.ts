/**
 * `GATHER_PLAIN_HTTP=1` lets the production build work over plain
 * http://localhost, for the end-to-end tests: WebKit (the engine of Safari on
 * iPhone) drops `Secure` cookies there and follows the CSP's
 * `upgrade-insecure-requests` to https://localhost, where nothing answers, so
 * no script would load. It turns off the `Secure` session cookie, that CSP
 * rule and HSTS. Set it for both `next build` and `next start` (the headers
 * are fixed at build time). It is ignored on Vercel.
 */
export const PLAIN_HTTP = process.env.GATHER_PLAIN_HTTP === "1" && !process.env.VERCEL;
