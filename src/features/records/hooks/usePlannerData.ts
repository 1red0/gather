"use client";

import { api } from "@/shared/client/api";
import { markOptions, pickedVenues, type EventVenues } from "@/features/expenses/model/venue-choice";
import type { WeddingDates } from "@/shared/client/event-details";
import type { PlannerData } from "@/shared/domain/records";
import { t } from "@/shared/i18n";

import { useLoaded } from "@/shared/hooks/useLoaded";
import { useOnReturn } from "@/shared/hooks/useOnReturn";

type PlannedEvent = EventVenues & WeddingDates;

/** Every list, in one request (see /api/v1/overview), with the venues that don't count marked as options. */
async function loadPlan() {
  const [data, event] = await Promise.all([api<PlannerData>("/api/v1/overview"), api<PlannedEvent>("/api/v1/event")]);
  const picked = pickedVenues(event);
  const venues = markOptions(data.venues, picked).sort((left, right) => left.id - right.id);
  return { data: { ...data, venues }, event, picked };
}

/** Every list with the event, for the dashboard, the calendar and the expense report. */
export function usePlannerData() {
  const { data: plan, error, reload } = useLoaded(loadPlan, t("Could not load the planning data."));
  useOnReturn(reload);
  return { data: plan?.data ?? null, event: plan?.event ?? null, picked: plan?.picked ?? null, error, reload };
}
