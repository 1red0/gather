import type { Metadata, Viewport } from "next";

import { LanguageProvider } from "@/components/Language";
import { VercelInsights } from "@/components/VercelInsights";

import "./globals.css";

export const metadata: Metadata = {
  title: "Gather | Planificator de nuntă",
  description: "Invitați, mese, furnizori și costuri pentru nuntă, într-un singur loc.",
};

export const viewport: Viewport = {
  themeColor: "#203a2f",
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
