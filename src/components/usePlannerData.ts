"use client";

import { useEffect, useState } from "react";

import { listAll } from "@/lib/client/api";
import type { PlannerData } from "@/lib/client/expenses";
import { resource, resourceKeys } from "@/lib/client/resources";
import { t, tServer } from "@/lib/i18n";

/** Loads every resource for the dashboard and expense report. */
export function usePlannerData() {
  const [data, setData] = useState<PlannerData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all(resourceKeys.map(async (key) => [key, await listAll(resource(key).endpoint)] as const))
      .then((entries) => {
        if (cancelled) return;
        const loaded = Object.fromEntries(entries) as PlannerData;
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
