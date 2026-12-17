"use client";

import { useEffect, useState } from "react";

import { api } from "@/lib/client/api";
import type { PlannerData } from "@/lib/client/expenses";
import { t, tServer } from "@/lib/i18n";

/** Loads every resource for the dashboard and expense report. */
export function usePlannerData() {
  const [data, setData] = useState<PlannerData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    // One request for every list (see /api/v1/overview), not one per list.
    api<PlannerData>("/api/v1/overview")
      .then((loaded) => {
        if (cancelled) return;
        loaded.venues.sort((left, right) => left.id - right.id);
        setData(loaded);
      })
      .catch((loadError) => !cancelled && setError(tServer((loadError as Error).message) || t("Could not load the planning data.")));
    return () => {
      cancelled = true;
    };
  }, []);

  return { data, error };
}
