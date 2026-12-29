import type { MetadataRoute } from "next";

import { languagesOf, SEARCHABLE_PAGES, SITE_URL } from "@/shared/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return SEARCHABLE_PAGES.map((path) => {
    const languages = languagesOf(path);
    return {
      url: `${SITE_URL}${path}`,
      ...(languages && {
        alternates: {
          languages: Object.fromEntries(Object.entries(languages).map(([lang, to]) => [lang, `${SITE_URL}${to}`])),
        },
      }),
    };
  });
}
