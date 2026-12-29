import type { Metadata } from "next";

/**
 * The app's public address, without a slash at the end. Vercel names the
 * project's production domain in every build, a custom one once it has it, so
 * canonical addresses, the sitemap and link previews follow it on their own.
 */
export const SITE_URL = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : `http://localhost:${process.env.PORT ?? 3000}`;

/** The pages search engines may list: open to everyone and about nobody. */
export const SEARCHABLE_PAGES = ["/", "/en", "/login", "/sign-up"] as const;
type SearchablePage = (typeof SEARCHABLE_PAGES)[number];

/** The home page has an address in each language; the rest are only in Romanian for search engines. */
const HOME_LANGUAGES = { ro: "/", en: "/en", "x-default": "/" } as const;
/** The other languages of a page, itself included, as search engines want them. */
export const languagesOf = (path: SearchablePage): Record<string, string> | undefined =>
  path === "/" || path === "/en" ? HOME_LANGUAGES : undefined;

/**
 * The pictures of link previews (1200x630, under 300 KB or WhatsApp may leave
 * them out). They are files in public/, not opengraph-image files next to the
 * page, whose address would hold the RSVP link's token.
 */
const PICTURES = {
  app: { url: "/link-preview.jpg", width: 1200, height: 630, alt: "Gather, planificator de nuntă" },
  appEn: { url: "/link-preview-en.jpg", width: 1200, height: 630, alt: "Gather, wedding planner" },
  invitation: { url: "/link-preview-invitation.jpg", width: 1200, height: 630, alt: "Invitație la nuntă" },
};

/**
 * Lets browsers install the app from a page (src/app/manifest.webmanifest).
 * Only for the planner and the ways into it: an installed app opens the
 * planner, which would be the wrong thing for a guest who keeps their
 * invitation on the Home Screen, or for the demo.
 */
export const INSTALLABLE: Metadata = {
  manifest: "/manifest.webmanifest",
  appleWebApp: { title: "Gather", statusBarStyle: "default" },
};

interface PageText {
  title: string;
  description: string;
}

/** What WhatsApp, Messenger and the like show for a link. In the page's language, and never a name: they read it without knowing who asks. */
export function linkPreview(
  { title, description }: PageText,
  picture: keyof typeof PICTURES = "app",
): NonNullable<Metadata["openGraph"]> {
  return {
    type: "website",
    siteName: "Gather",
    locale: picture === "appEn" ? "en_GB" : "ro_RO",
    title,
    description,
    images: [PICTURES[picture]],
  };
}

/** The metadata of a page search engines may list. Its canonical address leaves out `?next=…`. */
export function searchablePage(path: SearchablePage, text: PageText): Metadata {
  return {
    ...text,
    ...INSTALLABLE,
    robots: { index: true, follow: true },
    alternates: { canonical: path, languages: languagesOf(path) },
    openGraph: { ...linkPreview(text, path === "/en" ? "appEn" : "app"), url: path },
  };
}
