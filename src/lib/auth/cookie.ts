/** Kept separate so the proxy can import it without pulling in the database. */
import { PLAIN_HTTP } from "@/lib/plain-http";

/** `Secure` session cookies in production, unless served over plain HTTP for the end-to-end tests. */
export const SECURE_COOKIES = process.env.NODE_ENV === "production" && !PLAIN_HTTP;

/** `__Host-` binds a cookie to this exact host over HTTPS (production only). */
const named = (name: string) => (SECURE_COOKIES ? `__Host-${name}` : name);

export const SESSION_COOKIE = named("gather_session");

/** Holds a trip to Google and back, while it lasts (src/lib/auth/google.ts). */
export const GOOGLE_TRIP_COOKIE = named("gather_google_trip");

/** Holds a Google account that has just signed in and has no Gather account yet. */
export const GOOGLE_NEW_COOKIE = named("gather_google_new");

/** Says that someone who has no password has just shown Google it's them. */
export const GOOGLE_CONFIRMED_COOKIE = named("gather_google_confirmed");
