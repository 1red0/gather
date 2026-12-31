import { api, listAll } from "@/shared/client/api";
import type { Guest, Venue } from "@/shared/domain/records";

import type { PlannerEvent } from "./event-form";

/** What the Event page shows. */
export interface EventData {
  event: PlannerEvent;
  venues: Venue[];
  guests: Guest[];
}

export async function loadEvent(): Promise<EventData> {
  const [event, venues, guests] = await Promise.all([
    api<PlannerEvent>("/api/v1/event"),
    listAll("venues"),
    listAll("guests"),
  ]);
  return { event, venues, guests };
}
