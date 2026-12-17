/** Kept separate so the proxy can import it without pulling in the database. */

/**
 * Session cookies are `Secure` in production. The end-to-end tests run the
 * production build over plain http://localhost, where WebKit (the engine of
 * Safari on iPhone) drops `Secure` cookies, so they set
 * `GATHER_INSECURE_COOKIES=1`. It is ignored on Vercel.
 */
const insecureForTests = process.env.GATHER_INSECURE_COOKIES === "1" && !process.env.VERCEL;

export const SECURE_COOKIES = process.env.NODE_ENV === "production" && !insecureForTests;

/** `__Host-` binds the cookie to this exact host over HTTPS (production only). */
export const SESSION_COOKIE = SECURE_COOKIES ? "__Host-gather_session" : "gather_session";
