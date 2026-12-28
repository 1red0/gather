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
export const SEARCHABLE_PAGES = ["/login", "/sign-up"] as const;

/**
 * The pictures of link previews (1200x630, under 300 KB or WhatsApp may leave
 * them out). They are files in public/, not opengraph-image files next to the
 * page, whose address would hold the RSVP link's token.
 */
const PICTURES = {
  app: { url: "/link-preview.jpg", width: 1200, height: 630, alt: "Gather, planificator de nuntă" },
  invitation: { url: "/link-preview-invitation.jpg", width: 1200, height: 630, alt: "Invitație la nuntă" },
};

interface PageText {
  title: string;
  description: string;
}

/** What WhatsApp, Messenger and the like show for a link. In Romanian, and never a name: they read it without knowing who asks. */
export function linkPreview({ title, description }: PageText, picture: keyof typeof PICTURES = "app"): NonNullable<Metadata["openGraph"]> {
  return { type: "website", siteName: "Gather", locale: "ro_RO", title, description, images: [PICTURES[picture]] };
}

/** The metadata of a page search engines may list. Its canonical address leaves out `?next=…`. */
export function searchablePage(path: (typeof SEARCHABLE_PAGES)[number], text: PageText): Metadata {
  return { ...text, robots: { index: true, follow: true }, alternates: { canonical: path }, openGraph: { ...linkPreview(text), url: path } };
}
