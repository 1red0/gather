"use client";

import { useEffect, useState } from "react";

import { listAll } from "@/lib/client/api";
import type { PlannerData } from "@/lib/client/expenses";
import { resource, resourceKeys } from "@/lib/client/resources";
import { t, tServer } from "@/lib/i18n";

import { usePlanner } from "./PlannerContext";

/** Loads every resource for the dashboard and expense report. */
export function usePlannerData() {
  const { venueId, setVenueId } = usePlanner();
  const [data, setData] = useState<PlannerData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all(resourceKeys.map(async (key) => [key, await listAll(resource(key).endpoint)] as const))
      .then((entries) => {
        if (cancelled) return;
        const loaded = Object.fromEntries(entries) as PlannerData;
        // Restaurants are the cost alternatives; church and City Hall venues aren't.
        loaded.venues = loaded.venues.filter((venue) => (venue.venue_type ?? "restaurant") === "restaurant");
        loaded.venues.sort((left, right) => left.id - right.id);
        setData(loaded);
      })
      .catch((loadError) => !cancelled && setError(tServer((loadError as Error).message) || t("Could not load the planning data.")));
    return () => {
      cancelled = true;
    };
  }, []);

  // Fall back to the first venue when none (or a deleted one) is remembered.
  useEffect(() => {
    if (!data) return;
    if (!data.venues.some((venue) => String(venue.id) === venueId) && data.venues.length) {
      setVenueId(String(data.venues[0].id));
    }
    // Only when data arrives; clearing the venue on the expenses page is allowed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  return { data, error };
}
