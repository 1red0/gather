"use client";

import { api } from "@/lib/client/api";
import { markOptions, pickedVenues, type EventVenues } from "@/lib/client/venue-choice";
import type { PlannerData } from "@/lib/domain/records";
import { t } from "@/lib/i18n";

import { useLoaded } from "./useLoaded";

/** Every list, in one request (see /api/v1/overview), with the venues that don't count marked as options. */
async function loadPlan() {
  const [data, event] = await Promise.all([api<PlannerData>("/api/v1/overview"), api<EventVenues>("/api/v1/event")]);
  const picked = pickedVenues(event);
  const venues = markOptions(data.venues, picked).sort((left, right) => left.id - right.id);
  return { data: { ...data, venues }, picked };
}

/** Loads every resource for the dashboard, the calendar and the expense report. */
export function usePlannerData() {
  const { data: plan, error, reload } = useLoaded(loadPlan, t("Could not load the planning data."));
  return { data: plan?.data ?? null, picked: plan?.picked ?? null, error, reload };
}
