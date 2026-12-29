import type { Metadata } from "next";

import { ApiReference } from "@/features/api-reference/ui/ApiReference";

export const metadata: Metadata = { title: "API | Gather" };

export default function ApiReferencePage() {
  return <ApiReference />;
}
