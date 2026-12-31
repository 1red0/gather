/**
 * Which venues count in the budget. A wedding has one place of each type: the
 * one picked on the Event page, or, before one is picked, the first added. The
 * others of that type are options, to compare with it. With a ceremony held at
 * a restaurant, no church (or City Hall) counts.
 */
import type { PlannerData, VenueChoice } from "@/shared/domain/records";

import { api } from "@/shared/client/api";
import { buildExpenseReport } from "./expense-report";
import { ifEveryoneComes, ifSoManyCome } from "./guests-counted";
import { paidShown, VENUE_ORDER, venueType, type VenueType } from "./venues";

/** The venue picked for each type on the Event page; null while there is none. */
export type PickedVenues = Record<VenueType, number | null>;

/** The part of `/api/v1/event` that says which venues were picked. */
export interface EventVenues {
  venue_id: number | null;
  church: { venue_id: number | null };
  city_hall: { venue_id: number | null };
}

export const pickedVenues = (event: EventVenues): PickedVenues => ({
  restaurant: event.venue_id,
  church: event.church.venue_id,
  city_hall: event.city_hall.venue_id,
});

const ofType = <T extends VenueChoice>(venues: T[], type: VenueType): T[] =>
  venues.filter((venue) => venueType(venue) === type).sort((left, right) => left.id - right.id);

/** Whether an added venue is the first of its type, with none picked for its place. */
export const isFirstOfType = (added: VenueChoice, others: VenueChoice[], picked: PickedVenues): boolean =>
  picked[venueType(added)] === null && ofType(others, venueType(added)).length === 0;

/** The venue of a type that counts; none when that ceremony is held at a restaurant. */
function countedOf(venues: VenueChoice[], type: VenueType, picked: PickedVenues): VenueChoice | undefined {
  const place = venues.find((venue) => venue.id === picked[type]);
  if (place && venueType(place) === type) return place;
  if (place && type !== "restaurant" && venueType(place) === "restaurant") return undefined;
  return ofType(venues, type)[0];
}

/** The venues, with `is_option` on those that don't count. */
export function markOptions(venues: VenueChoice[], picked: PickedVenues): VenueChoice[] {
  const counted = new Set(VENUE_ORDER.map((type) => countedOf(venues, type, picked)?.id));
  return venues.map((venue) => ({ ...venue, is_option: !counted.has(venue.id) }));
}

export interface VenueOption {
  venue: VenueChoice;
  /** True for the one in the budget's total. */
  counted: boolean;
  /** What it would cost if picked; null when it isn't priced yet. */
  cost: number | null;
  /** What the whole wedding would cost with it. */
  total: number;
  /** What was already paid to it. */
  paid: number;
  /** Whether everyone the costs are for has a place; null while its capacity isn't entered. */
  fits: boolean | null;
  /** The part of that total already paid to the other venues of its type. */
  paidElsewhere: number;
}

export interface VenueComparison {
  type: VenueType;
  options: VenueOption[];
}

/**
 * The venues of each type, and what the wedding is estimated to cost with each
 * of them: for everyone who may still come, or for a number of guests.
 */
export function priceVenues(planned: PlannerData, guestCount: number | null = null): VenueComparison[] {
  const data = guestCount === null ? ifEveryoneComes(planned) : ifSoManyCome(planned, guestCount);
  return VENUE_ORDER.map((type) => ({ type, venues: ofType(data.venues, type) }))
    .filter(({ venues }) => venues.length > 0)
    .map(({ type, venues }) => ({
      type,
      options: venues.map((venue) => {
        const instead = data.venues.map((other) =>
          venueType(other) === type ? { ...other, is_option: other.id !== venue.id } : other,
        );
        const report = buildExpenseReport({ ...data, venues: instead }, String);
        return {
          venue,
          counted: !venue.is_option,
          cost: report.venues.find((one) => one.venue.id === venue.id)?.cost ?? null,
          total: report.total,
          paid: paidShown(venue),
          fits: venue.capacity === null ? null : report.guestCount <= venue.capacity,
          paidElsewhere: venues.reduce((sum, other) => (other === venue ? sum : sum + paidShown(other)), 0),
        };
      }),
    }));
}

/** The types with several venues to choose between. */
export const compareVenues = (planned: PlannerData, guestCount: number | null = null): VenueComparison[] =>
  priceVenues(planned, guestCount).filter(
    ({ options }) => options.length > 1 && options.some(({ counted }) => counted),
  );

const EVENT_FIELD: Record<VenueType, string> = {
  restaurant: "venue_id",
  church: "church_venue_id",
  city_hall: "city_hall_venue_id",
};

/** Picks the venue of a type, as the Event page does (null: none). The dates and the other venues stay as they are. */
export async function pickVenue(type: VenueType, id: number | null): Promise<void> {
  await api("/api/v1/event", { method: "PATCH", body: { [EVENT_FIELD[type]]: id } });
}
