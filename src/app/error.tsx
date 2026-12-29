"use client";

import { PageCrashed } from "@/shared/ui/PageProblem";

export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  return <PageCrashed error={error} retry={retry} />;
}
