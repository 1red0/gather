import type { Metadata } from "next";

import { DemoShell } from "@/features/demo/ui/Demo";
import { linkPreview } from "@/shared/site";

const ABOUT = {
  title: "Demo Gather, cu o nuntă inventată",
  description: "Încearcă planificatorul de nuntă fără cont: invitați, mese, buget și invitații, cu date inventate.",
};

/** Not for search engines: the home page is, and links here. */
export const metadata: Metadata = { ...ABOUT, openGraph: linkPreview(ABOUT) };

export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return <DemoShell>{children}</DemoShell>;
}
