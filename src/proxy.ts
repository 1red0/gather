import { timingSafeEqual } from "node:crypto";

import { NextResponse, type NextRequest } from "next/server";

/**
 * Optional password protection for the whole app (pages and API).
 *
 * When APP_PASSWORD is set, browsers ask for it with the standard HTTP Basic
 * Auth prompt (any user name, or APP_USERNAME if set). When it is not set,
 * the app is open, which is fine locally but not on a public URL.
 */
export function proxy(request: NextRequest) {
  const password = process.env.APP_PASSWORD;
  if (!password) return NextResponse.next();

  const expectedUser = process.env.APP_USERNAME;
  const header = request.headers.get("authorization") ?? "";
  if (header.startsWith("Basic ")) {
    const decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
    const separator = decoded.indexOf(":");
    const user = decoded.slice(0, separator);
    const given = decoded.slice(separator + 1);
    if (separator >= 0 && safeEqual(given, password) && (!expectedUser || safeEqual(user, expectedUser))) {
      return NextResponse.next();
    }
  }

  return new NextResponse(JSON.stringify({ detail: "Authentication required" }), {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="Wedding planner", charset="UTF-8"',
      "Content-Type": "application/json",
    },
  });
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export const config = {
  // Everything except build assets, which contain no planner data.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
