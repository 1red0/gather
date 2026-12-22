import type { Metadata, Viewport } from "next";

import { LanguageProvider } from "@/components/Language";
import { VercelInsights } from "@/components/VercelInsights";
import { DARK_THEME_COLOR, PALETTE } from "@/lib/palette";

import "./globals.css";

export const metadata: Metadata = {
  title: "Gather | Planificator de nuntă",
  description: "Invitați, mese, furnizori și costuri pentru nuntă, într-un singur loc.",
};

export const viewport: Viewport = {
  // Both themes, so the first paint is already dark on a dark device.
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: PALETTE.sidebar },
    { media: "(prefers-color-scheme: dark)", color: DARK_THEME_COLOR },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ro">
      <body>
        <LanguageProvider>{children}</LanguageProvider>
        <VercelInsights />
      </body>
    </html>
  );
}
