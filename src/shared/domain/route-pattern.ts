/** The request header in which proxy.ts tells a route which one it is, as "GET /api/v1/guests/:id". */
import { itemAt } from "@/shared/item-at";

export const ROUTE_HEADER = "x-gather-route";

/**
 * Every fixed part of an address in src/app. An address can hold a guest's
 * name, an RSVP token or an invite, so only the parts listed here are ever
 * sent to the monitoring; tests/server/monitoring.test.ts compares it with src/app.
 */
const FIXED = new Set([
  "account",
  "accounts",
  "api",
  "api-reference",
  "appearance",
  "attachments",
  "attires",
  "auth",
  "available",
  "by-exact-name",
  "by-menu-type",
  "by-name",
  "by-side",
  "budget",
  "by-type",
  "calendar",
  "callback",
  "ceremony-guests",
  "children",
  "complete",
  "confirm",
  "contact",
  "content",
  "dashboard",
  "day",
  "day-moments",
  "decorations",
  "definition",
  "demo",
  "email",
  "en",
  "entertainments",
  "event",
  "exchange-rate",
  "expenses",
  "export",
  "features",
  "first-steps",
  "google",
  "guests",
  "health",
  "history",
  "import",
  "invitation",
  "invite",
  "invites",
  "leave",
  "lettering",
  "limit",
  "link",
  "login",
  "logout",
  "look",
  "manifest.webmanifest",
  "many",
  "material",
  "me",
  "members",
  "monitoring",
  "new-password",
  "occupancy",
  "open",
  "other-expenses",
  "move",
  "overview",
  "owner",
  "palette",
  "partner",
  "password",
  "photo-videos",
  "privacy",
  "room",
  "rsvp",
  "rsvp-link",
  "seating",
  "settings",
  "several",
  "sign-up",
  "storage",
  "sw.js",
  "swap-seats",
  "tables",
  "tasks",
  "undo",
  "username",
  "v1",
  "venues",
  "weddings",
]);

/** An address without what is particular to one visit: `/rsvp/k3J…` becomes `/rsvp/:id`. */
export function routePattern(pathname: string): string {
  const parts = itemAt(pathname.split(/[?#]/, 1), 0).split("/").filter(Boolean);
  return `/${parts
    .slice(0, 8)
    .map((part) => (FIXED.has(part) ? part : ":id"))
    .join("/")}`;
}
