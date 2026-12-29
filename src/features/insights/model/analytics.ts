/**
 * Page addresses as sent to Vercel Web Analytics and Speed Insights. An RSVP
 * link's token is an access key for that guest, and an invite link's one for the
 * wedding, so they are replaced with a placeholder, and query strings (e.g. the login page's `next=`) are dropped.
 */
import { itemAt } from "@/shared/item-at";

export function redactUrl(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.pathname = parsed.pathname.replace(/^\/(rsvp|invite)\/[^/]+/, "/$1/[token]");
    parsed.search = "";
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return itemAt(url.replace(/\/(rsvp|invite)\/[^/?#]+/, "/$1/[token]").split(/[?#]/, 1), 0);
  }
}
