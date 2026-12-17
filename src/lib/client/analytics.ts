/**
 * Page addresses as sent to Vercel Web Analytics and Speed Insights. An RSVP
 * link's token is an access key for that guest, so it is replaced with a
 * placeholder, and query strings (e.g. the login page's `next=`) are dropped.
 */
export function redactUrl(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.pathname = parsed.pathname.replace(/^\/rsvp\/[^/]+/, "/rsvp/[token]");
    parsed.search = "";
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return url.replace(/\/rsvp\/[^/?#]+/, "/rsvp/[token]").replace(/[?#].*$/, "");
  }
}
