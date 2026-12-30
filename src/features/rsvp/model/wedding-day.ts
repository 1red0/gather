import { todayIso } from "@/shared/client/format";

import type { RsvpLink } from "./rsvp-link";

/** Whether the days on an invitation are still to come, have one that is today, or are all over. */
export type Phase = "before" | "today" | "after";

export function phaseOf({ event, places = [] }: RsvpLink, today = todayIso()): Phase {
  const days = [event?.event_date, ...places.map(({ date }) => date)].filter((day) => typeof day === "string");
  if (days.includes(today)) return "today";
  return days.length > 0 && days.every((day) => day < today) ? "after" : "before";
}

/** What the couple hasn't said yet; null in a sample, which has no places. */
export function stillToCome({ event, places }: RsvpLink): "both" | "date" | "place" | null {
  if (!places) return null;
  const hasDate = !!event?.event_date;
  const hasPlace = places.some(({ location_name }) => location_name !== null);
  if (hasDate) return hasPlace ? null : "place";
  return hasPlace ? "date" : "both";
}
