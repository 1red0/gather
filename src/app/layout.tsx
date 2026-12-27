import type { Metadata, Viewport } from "next";
import { Suspense } from "react";

import { LanguageProvider } from "@/components/Language";
import { Monitoring } from "@/components/Monitoring";
import { VercelInsights } from "@/components/VercelInsights";
import { THEME_SCRIPT } from "@/lib/client/theme";
import { browserMonitoringOn } from "@/lib/monitoring/browser-reports";
import { THEME_COLORS } from "@/lib/palette";

import "./globals.css";

export const metadata: Metadata = {
  title: "Gather | Planificator de nuntă",
  description: "Invitați, mese, furnizori și costuri pentru nuntă, într-un singur loc.",
};

export const viewport: Viewport = {
  // What a dark device shows before the theme script runs (src/lib/client/theme.ts).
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
