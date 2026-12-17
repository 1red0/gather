/** Kept separate so the proxy can import it without pulling in the database. */
export const SECURE_COOKIES = process.env.NODE_ENV === "production";

/** `__Host-` binds the cookie to this exact host over HTTPS (production only). */
export const SESSION_COOKIE = SECURE_COOKIES ? "__Host-gather_session" : "gather_session";
