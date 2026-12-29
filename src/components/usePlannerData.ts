"use client";

import { useCallback, useEffect, useState } from "react";

import { api } from "@/lib/client/api";
import type { PlannerData } from "@/lib/client/expenses";
import { markOptions, pickedVenues, type EventVenues, type PickedVenues } from "@/lib/client/venue-choice";
import { t, tServer } from "@/lib/i18n";

/** Loads every resource for the dashboard, the calendar and the expense report, with the venues that don't count marked as options. */
export function usePlannerData() {
  const [data, setData] = useState<PlannerData | null>(null);
  const [picked, setPicked] = useState<PickedVenues | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const reload = useCallback(() => setReloadCount((count) => count + 1), []);

  useEffect(() => {
    let cancelled = false;
    // One request for every list (see /api/v1/overview), not one per list.
    Promise.all([api<PlannerData>("/api/v1/overview"), api<EventVenues>("/api/v1/event")])
      .then(([loaded, event]) => {
        if (cancelled) return;
        const chosen = pickedVenues(event);
        setPicked(chosen);
        setData({ ...loaded, venues: markOptions(loaded.venues, chosen).sort((left, right) => left.id - right.id) });
        setError(null);
      })
      .catch(
        (loadError) =>
          !cancelled && setError(tServer((loadError as Error).message) || t("Could not load the planning data.")),
      );
    return () => {
      cancelled = true;
    };
  }, [reloadCount]);

  return { data, picked, error, reload };
}
