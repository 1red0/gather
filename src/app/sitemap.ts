import type { MetadataRoute } from "next";

import { SEARCHABLE_PAGES, SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return SEARCHABLE_PAGES.map((path) => ({ url: `${SITE_URL}${path}` }));
}
