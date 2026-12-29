import type { MetadataRoute } from "next";

import { SITE_URL } from "@/shared/site";

/**
 * RSVP and invite links aren't named here on purpose: a search engine that may
 * not open a page can't see that it says "noindex", and could still list its
 * address. next.config.ts and the pages themselves say it.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/auth/" },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
