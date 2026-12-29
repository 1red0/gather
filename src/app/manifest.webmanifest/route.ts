import type { MetadataRoute } from "next";

import { THEME_COLORS } from "@/shared/appearance/palette";

/**
 * What an installed app is called, looks like and opens. A route and not
 * app/manifest.ts, which Next.js would link from every page, guests'
 * invitations included: see INSTALLABLE in src/shared/site.ts.
 */
const MANIFEST: MetadataRoute.Manifest = {
  // Browsers know the app by it: changing it makes installed ones a different app.
  id: "/",
  name: "Gather",
  short_name: "Gather",
  description: "Invitați, mese, furnizori și costuri pentru nuntă, într-un singur loc.",
  lang: "ro",
  // The planner; signed out, proxy.ts asks to sign in first.
  start_url: "/dashboard",
  scope: "/",
  display: "standalone",
  // The icon's own ground, so the opening screen is one colour.
  background_color: THEME_COLORS.green.light,
  theme_color: THEME_COLORS.green.light,
  icons: [
    { src: "/app-icons/icon-192.png", sizes: "192x192", type: "image/png" },
    { src: "/app-icons/icon-512.png", sizes: "512x512", type: "image/png" },
    // Android cuts it to its own shape, so its ground reaches the edges.
    { src: "/app-icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
};

export function GET() {
  return Response.json(MANIFEST, { headers: { "Content-Type": "application/manifest+json" } });
}
