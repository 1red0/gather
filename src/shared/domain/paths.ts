/** Where to go after signing in, from a `next` in the address: only a path on this site, or else the dashboard. */
export function pathAfterSignIn(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/dashboard";
  // Resolve it against a made-up site and keep only the path, so whatever the
  // browser makes of it, the destination can't be another site.
  const site = "https://gather.invalid";
  const url = URL.canParse(next, site) ? new URL(next, site) : null;
  if (url?.origin !== site || url.pathname.startsWith("//")) return "/dashboard";
  return `${url.pathname}${url.search}${url.hash}`;
}

/** Whether that is an invitation to join a wedding: someone comes for it whichever wedding is open, or none. */
export const isInvitation = (next: string | null | undefined): boolean => pathAfterSignIn(next).startsWith("/invite/");

/**
 * Where someone who has just signed in goes, with this many weddings. With
 * several, or none, they choose first: the page they came from may have been
 * about another one than the one that opens.
 */
export function destinationAfterSignIn(next: string | null | undefined, weddings: number): string {
  return weddings === 1 || isInvitation(next) ? pathAfterSignIn(next) : "/weddings";
}

/** A page's address that keeps where to go after signing in; `path` may have a query already. */
export function withNext(path: string, next: string | null | undefined): string {
  const destination = pathAfterSignIn(next);
  return destination === "/dashboard"
    ? path
    : `${path}${path.includes("?") ? "&" : "?"}next=${encodeURIComponent(destination)}`;
}
