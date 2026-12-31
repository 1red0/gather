"use client";

import { useLoaded } from "@/shared/hooks/useLoaded";
import { useOnReturn } from "@/shared/hooks/useOnReturn";
import type { WeddingBudget } from "@/shared/domain/schemas/event";
import { t } from "@/shared/i18n";

export const BUDGET_PATH = "/api/v1/budget";

/** The wedding's total budget; `settled` once the server has answered, or failed to. */
export function useWeddingBudget() {
  const { data: budget, error, reload } = useLoaded<WeddingBudget>(BUDGET_PATH, t("Could not load the budget."));
  useOnReturn(reload);
  return { budget, error, settled: budget !== null || error !== null, reload };
}

export type LoadedBudget = ReturnType<typeof useWeddingBudget>;
