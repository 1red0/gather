import { NextResponse, type NextRequest } from "next/server";

import { SESSION_COOKIE } from "@/server/auth/cookie";
import { LANG_COOKIE } from "@/shared/i18n/cookie";
import { ROUTE_HEADER, routePattern } from "@/shared/domain/route-pattern";

/**
 * Sends visitors without a session cookie to the login page (or answers 401
 * for API calls). This is only a fast first check: every API route verifies
 * the session against the database (see `respond()` in src/server/http.ts), and
 * pages hold no data of their own.
 */
const PUBLIC_PATHS = new Set([
  "/login",
  "/sign-up",
  "/sign-up/google",
  "/privacy",
  // The home page (Romanian and English) and the demo hold only invented data.
  "/",
  "/en",
  "/demo",
  "/api/auth/login",
  "/api/auth/sign-up",
  "/api/auth/logout",
  "/api/auth/google",
  "/api/auth/google/callback",
  "/api/auth/google/sign-up",
  "/api/health",
  "/api/monitoring",
]);
/** Guests' own RSVP pages, links that invite someone to a wedding and calendars that an app follows; the routes check the link's token themselves. */
const PUBLIC_PREFIXES = ["/demo/", "/rsvp/", "/api/rsvp/", "/invite/", "/api/invite/", "/api/calendar/"];

/** The first part of every page's address that needs an account. Anything else that isn't public doesn't exist. */
const ACCOUNT_PAGES = new Set([
  "accounts",
  "api-reference",
  "attires",
  "calendar",
  "dashboard",
  "decorations",
  "entertainments",
  "event",
  "expenses",
  "guests",
  "history",
  "invitation",
  "members",
  "new-password",
  "other-expenses",
  "photo-videos",
  "seating",
  "settings",
  "tables",
  "tasks",
  "venues",
  "weddings",
]);

/** "/en/demo", as people guess it from "/en": the demo, in English. */
function englishDemo(request: NextRequest): NextResponse {
  const response = NextResponse.redirect(new URL("/demo/dashboard", request.url));
  response.cookies.set(LANG_COOKIE, "en", { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  return response;
}

/** For someone signed out, at an address that isn't open to everyone. */
function turnAway(request: NextRequest): NextResponse {
  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ detail: "Authentication required" }, { status: 401 });
  }

  // The page that says so, not a sign-in form to get to it.
  if (!ACCOUNT_PAGES.has(pathname.split("/")[1] ?? "")) return NextResponse.next();

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(loginUrl);
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  // Whoever is signed in comes for their wedding, not to read about the app.
  if (pathname === "/" && request.cookies.has(SESSION_COOKIE))
    return NextResponse.redirect(new URL("/dashboard", request.url));
  if (pathname === "/en/demo") return englishDemo(request);
  const isPublic = PUBLIC_PATHS.has(pathname) || PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  if (isPublic || request.cookies.has(SESSION_COOKIE)) {
    if (!pathname.startsWith("/api/")) return NextResponse.next();
    // A route handler isn't told which route it is; the monitoring needs to know.
    const headers = new Headers(request.headers);
    headers.set(ROUTE_HEADER, `${request.method} ${routePattern(pathname)}`);
    return NextResponse.next({ request: { headers } });
  }

  return turnAway(request);
}

export const config = {
  // Everything except build assets, the tab icons, what an installed app needs, what search engines and link
  // previews read, the home page's pictures, the PDFs' fonts, and Vercel's analytics scripts and endpoints (/_vercel/…),
  // which contain no planner data and must load on the login and RSVP pages too.
  matcher: [
    "/((?!_next/static|_next/image|_vercel|favicon.ico|icon.svg|apple-icon.png|app-icons/|manifest.webmanifest|sw.js|robots.txt|sitemap.xml|link-preview.jpg|link-preview-en.jpg|link-preview-invitation.jpg|home/|fonts/).*)",
  ],
};
