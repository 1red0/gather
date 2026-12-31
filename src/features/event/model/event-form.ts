import type { EventDetails, InvitationPlace } from "@/shared/client/event-details";
import { inDayOrder, isAfter } from "@/shared/domain/day-order";
import type { Venue } from "@/shared/domain/records";

interface Ceremony {
  venue_id: number | null;
  date: string | null;
  time: string | null;
}

/** The event as the planner's API returns it. */
export interface PlannerEvent extends EventDetails {
  venue_id: number | null;
  church: Ceremony;
  city_hall: Ceremony;
}

export type Slot = InvitationPlace["kind"];

/** What is typed for one place. */
export interface SlotForm {
  date: string;
  time: string;
  venue_id: string;
}
export type EventForm = Record<Slot, SlotForm>;

const toSlot = ({ date, time, venue_id }: Ceremony): SlotForm => ({
  date: date ?? "",
  time: time ?? "",
  venue_id: venue_id === null ? "" : String(venue_id),
});

export const toForm = ({ event_date, event_time, venue_id, church, city_hall }: PlannerEvent): EventForm => ({
  restaurant: toSlot({ date: event_date, time: event_time, venue_id }),
  church: toSlot(church),
  city_hall: toSlot(city_hall),
});

const fromSlot = ({ date, time, venue_id }: SlotForm): Ceremony => ({
  date: date || null,
  time: time || null,
  venue_id: venue_id ? Number(venue_id) : null,
});

/** The form as the API takes it. */
export function toPayload(form: EventForm) {
  const [party, church, cityHall] = [
    fromSlot(form.restaurant),
    fromSlot(form.church),
    fromSlot(form.city_hall),
  ] as const;
  return {
    event_date: party.date,
    event_time: party.time,
    venue_id: party.venue_id,
    church_date: church.date,
    church_time: church.time,
    church_venue_id: church.venue_id,
    city_hall_date: cityHall.date,
    city_hall_time: cityHall.time,
    city_hall_venue_id: cityHall.venue_id,
  };
}

export const sameForm = (one: EventForm, other: EventForm): boolean => JSON.stringify(one) === JSON.stringify(other);

export const chosenVenue = ({ venue_id }: SlotForm, venues: Venue[]): Venue | undefined =>
  venues.find((venue) => String(venue.id) === venue_id);

/** The venues to choose from for a place: its own kind, and, for a ceremony, the restaurants it can be held at. */
export const venuesFor = (slot: Slot, venues: Venue[]): { own: Venue[]; restaurants: Venue[] } => ({
  own: venues.filter((venue) => venue.venue_type === slot),
  restaurants: slot === "restaurant" ? [] : venues.filter((venue) => venue.venue_type === "restaurant"),
});

/** Whether a ceremony, as typed, is only after the party: often a mistake, sometimes meant. */
export const isAfterParty = (slot: Slot, form: EventForm): boolean =>
  isAfter({ date: form[slot].date || form.restaurant.date, time: form[slot].time }, form.restaurant);

/** What a guest invited to everything will see once saved, in the order of the day. */
export const invitationPreview = (form: EventForm, venues: Venue[]): InvitationPlace[] =>
  inDayOrder(
    (["city_hall", "church", "restaurant"] as const)
      .filter((slot) => slot === "restaurant" || Object.values(form[slot]).some(Boolean))
      .map((slot) => {
        const venue = chosenVenue(form[slot], venues);
        return {
          kind: slot,
          date: form[slot].date || form.restaurant.date || null,
          time: form[slot].time || null,
          location_name: venue?.name ?? null,
          location_address: venue?.address ?? null,
          location_url: venue?.map_url ?? null,
        };
      }),
  );
