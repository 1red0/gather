import type { Metadata } from "next";

import { PageNotFound } from "@/shared/ui/PageProblem";

export const metadata: Metadata = { title: "Pagina nu există | Gather" };

export default function NotFound() {
  return <PageNotFound />;
}
