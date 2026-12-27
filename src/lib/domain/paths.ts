/** Where to go after signing in, from a `next` in the address: only a path on this site, or else the dashboard. */
export function pathAfterSignIn(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/dashboard";
  // Resolve it against a made-up site and keep only the path, so whatever the
  // browser makes of it, the destination can't be another site.
  const site = "http://gather.invalid";
  const url = URL.canParse(next, site) ? new URL(next, site) : null;
  if (url?.origin !== site || url.pathname.startsWith("//")) return "/dashboard";
  return `${url.pathname}${url.search}${url.hash}`;
}
