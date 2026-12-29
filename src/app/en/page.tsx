import { Home } from "@/features/home/ui/Home";
import { searchablePage } from "@/shared/site";

export const metadata = searchablePage("/en", {
  title: "Gather: wedding guest list, seating and budget",
  description:
    "A wedding planner with a guest list, online invitations your guests can answer, table seating and a budget. Try the demo without an account.",
});

export default function EnglishHome() {
  return <Home lang="en" />;
}
