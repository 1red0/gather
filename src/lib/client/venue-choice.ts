/**
 * Which venues count in the budget. A wedding has one place of each type: the
 * one picked on the Event page, or, before one is picked, the first added. The
 * others of that type are options, to compare with it.
 */
import { api, type ApiRecord } from "./api";
import { buildExpenseReport, paidShown, VENUE_ORDER, venueType, type PlannerData, type VenueType } from "./expenses";

/** The venue picked for each type on the Event page; null while there is none. */
export type PickedVenues = Record<VenueType, number | null>;

interface CeremonySlot {
  venue_id: number | null;
  date: string | null;
  time: string | null;
}

/** The part of `/api/v1/event` that says which venues were picked, and what goes back with them. */
export interface EventVenues {
  event_date: string | null;
  event_time: string | null;
  venue_id: number | null;
  church: CeremonySlot;
  city_hall: CeremonySlot;
}

export const pickedVenues = (event: EventVenues): PickedVenues => ({
  restaurant: event.venue_id,
  church: event.church.venue_id,
  city_hall: event.city_hall.venue_id,
});

const ofType = (venues: ApiRecord[], type: VenueType) => venues.filter((venue) => venueType(venue) === type).sort((left, right) => left.id - right.id);

/** The venues, with `is_option` on those that don't count. */
export function markOptions(venues: ApiRecord[], picked: PickedVenues): ApiRecord[] {
  const counted = new Set(
    VENUE_ORDER.map((type) => {
      const all = ofType(venues, type);
      return (all.find((venue) => venue.id === picked[type]) ?? all[0])?.id;
    }),
  );
  return venues.map((venue) => ({ ...venue, is_option: !counted.has(venue.id) }));
}

export interface VenueOption {
  venue: ApiRecord;
  /** True for the one in the budget's total. */
  counted: boolean;
  /** What it would cost if picked; null when it isn't priced yet. */
  cost: number | null;
  /** What the whole wedding would cost with it. */
  total: number;
  /** The part of that total already paid to the other venues of its type. */
  paidElsewhere: number;
}

export interface VenueComparison {
  type: VenueType;
  options: VenueOption[];
}

/** Each type with several venues, and what the wedding costs with each of them. */
export function compareVenues(data: PlannerData): VenueComparison[] {
  return VENUE_ORDER.map((type) => ({ type, venues: ofType(data.venues, type) }))
    .filter(({ venues }) => venues.length > 1)
    .map(({ type, venues }) => ({
      type,
      options: venues.map((venue) => {
        const instead = data.venues.map((other) => (venueType(other) === type ? { ...other, is_option: other.id !== venue.id } : other));
        const report = buildExpenseReport({ ...data, venues: instead }, String);
        return {
          venue,
          counted: !venue.is_option,
          cost: report.venues.find((one) => one.venue.id === venue.id)?.cost ?? null,
          total: report.total,
          paidElsewhere: venues.reduce((sum, other) => (other === venue ? sum : sum + paidShown(other)), 0),
        };
      }),
    }));
}

const EVENT_FIELD: Record<VenueType, string> = { restaurant: "venue_id", church: "church_venue_id", city_hall: "city_hall_venue_id" };

/** Picks the venue of a type, as the Event page does (null: none). The dates and the other venues stay as they are. */
export async function pickVenue(type: VenueType, id: number | null): Promise<void> {
  const { event_date, event_time, venue_id, church, city_hall } = await api<EventVenues>("/api/v1/event");
  await api("/api/v1/event", {
    method: "PUT",
    body: {
      event_date,
      event_time,
      venue_id,
      church_date: church.date,
      church_time: church.time,
      church_venue_id: church.venue_id,
      city_hall_date: city_hall.date,
      city_hall_time: city_hall.time,
      city_hall_venue_id: city_hall.venue_id,
      [EVENT_FIELD[type]]: id,
    },
  });
}
