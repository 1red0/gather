/** Kept separate so the proxy can import it without pulling in the database. */
import { PLAIN_HTTP } from "@/lib/plain-http";

/** `Secure` session cookies in production, unless served over plain HTTP for the end-to-end tests. */
export const SECURE_COOKIES = process.env.NODE_ENV === "production" && !PLAIN_HTTP;

/** `__Host-` binds the cookie to this exact host over HTTPS (production only). */
export const SESSION_COOKIE = SECURE_COOKIES ? "__Host-gather_session" : "gather_session";
