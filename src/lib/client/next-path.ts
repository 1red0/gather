import { useSyncExternalStore } from "react";

/** Where to go after signing in: the page's `next` parameter. Only same-site paths are allowed. */
export function nextPath(fallback = "/dashboard"): string {
  const next = new URLSearchParams(window.location.search).get("next");
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  // Resolve it against this site and keep only the path, so whatever the
  // browser makes of it, the destination can't be another site.
  const url = new URL(next, window.location.origin);
  return url.origin === window.location.origin ? `${url.pathname}${url.search}${url.hash}` : fallback;
}

/** The invite link someone is signing in or up for, or null. It comes before anything else they could open. */
export function invitePath(): string | null {
  const next = nextPath("");
  return next.startsWith("/invite/") ? next : null;
}

const noSubscription = () => () => {};

/** Added to the links between the sign-in and sign-up pages, so the invitation isn't lost on the way; empty without one. */
export function useInviteQuery(): string {
  const path = useSyncExternalStore(noSubscription, invitePath, () => null);
  return path ? `?next=${encodeURIComponent(path)}` : "";
}
