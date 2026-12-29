"use client";

import { PageCrashed } from "@/components/PageProblem";

export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  return <PageCrashed error={error} retry={retry} />;
}
