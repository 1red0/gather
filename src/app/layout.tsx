import type { Metadata, Viewport } from "next";
import { Suspense } from "react";

import { LanguageProvider } from "@/shared/appearance/Language";
import { Monitoring } from "@/features/insights/ui/Monitoring";
import { VercelInsights } from "@/features/insights/ui/VercelInsights";
import { THEME_SCRIPT } from "@/shared/appearance/theme";
import { browserMonitoringOn } from "@/shared/monitoring/browser-reports";
import { THEME_COLORS } from "@/shared/appearance/palette";
import { linkPreview, SITE_URL } from "@/shared/site";

import "./globals.css";

const ABOUT = {
  title: "Gather | Planificator de nuntă",
  description: "Invitați, mese, furnizori și costuri pentru nuntă, într-un singur loc.",
};

export const metadata: Metadata = {
  ...ABOUT,
  metadataBase: new URL(SITE_URL),
  openGraph: linkPreview(ABOUT),
  // Text takes the size picked in the phone's settings where the browser can (every size is in rem).
  other: { "text-scale": "scale" },
  // Private unless a page says otherwise: only searchablePage() (src/shared/site.ts) opens one to search engines.
  robots: { index: false, follow: false },
  // Proves to Google Search Console whose site this is.
  verification: { google: process.env.GOOGLE_SITE_VERIFICATION },
};

export const viewport: Viewport = {
  // What a dark device shows before the theme script runs (src/shared/appearance/theme.ts).
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: THEME_COLORS.green.light },
    { media: "(prefers-color-scheme: dark)", color: THEME_COLORS.green.dark },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // The theme script sets data-theme and data-palette before React runs.
    <html lang="ro" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <LanguageProvider>{children}</LanguageProvider>
        <VercelInsights />
        {browserMonitoringOn() && (
          // It reads the address, which a prerendered page doesn't know yet.
          <Suspense fallback={null}>
            <Monitoring />
          </Suspense>
        )}
      </body>
    </html>
  );
}
