import { Home } from "@/features/home/ui/Home";
import { searchablePage } from "@/shared/site";

export const metadata = searchablePage("/", {
  title: "Gather: invitați, mese și buget pentru nuntă",
  description:
    "Planificator de nuntă în română: lista de invitați, invitații online cu răspuns, așezarea la mese și bugetul. Încearcă demo-ul, fără cont.",
});

/** Signed-in visitors never see it: proxy.ts sends them to their wedding. */
export default function RomanianHome() {
  return <Home lang="ro" />;
}
