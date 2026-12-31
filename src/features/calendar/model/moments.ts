/** The wedding's own days: each ceremony, the party and the last day for answers. */
import type { CeremonyMoment, WeddingDates } from "@/shared/client/event-details";
import { answerChangeDeadline } from "@/shared/domain/dates";

export type Moment = "restaurant" | "church" | "city_hall" | "deadline";

export const MOMENT_TITLE: Record<Moment, string> = {
  city_hall: "Civil ceremony",
  church: "Religious ceremony",
  restaurant: "Wedding party at the restaurant",
  deadline: "Last day for RSVP answers",
};

export interface WeddingMoment {
  moment: Moment;
  /** YYYY-MM-DD */
  date: string;
  time: string | null;
  location_name: string | null;
}

/** Those that have a day. */
export function weddingMoments(event: WeddingDates): WeddingMoment[] {
  // A ceremony without a date of its own is on the wedding day, once anything about it is known.
  const ceremony = (one: CeremonyMoment) => ({
    ...one,
    date: one.date ?? (one.time || one.location_name ? event.event_date : null),
  });
  const all = [
    { moment: "city_hall" as const, ...ceremony(event.city_hall) },
    { moment: "church" as const, ...ceremony(event.church) },
    {
      moment: "restaurant" as const,
      date: event.event_date,
      time: event.event_time,
      location_name: event.location_name,
    },
    { moment: "deadline" as const, date: answerChangeDeadline(event.event_date), time: null, location_name: null },
  ];
  return all.flatMap(({ moment, date, time, location_name }) => (date ? [{ moment, date, time, location_name }] : []));
}
