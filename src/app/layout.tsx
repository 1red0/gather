import type { Metadata, Viewport } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "Gather | Wedding planner",
  description: "Plan guests, seating, vendors and costs for the wedding.",
};

export const viewport: Viewport = {
  themeColor: "#203a2f",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
