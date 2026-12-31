import type { PaidInRon, PlannerData, VenueChoice } from "@/shared/domain/records";

export type VenueType = "restaurant" | "church" | "city_hall";

/** The order venues are listed in, by type. */
export const VENUE_ORDER: VenueType[] = ["restaurant", "city_hall", "church"];

export const venueType = (venue: VenueChoice): VenueType =>
  VENUE_ORDER.includes(venue.venue_type) ? venue.venue_type : "restaurant";

/** What was handed over for an item (in RON, see recordInRon). */
export const paidShown = (record: PaidInRon) => record.paid_shown ?? record.amount_paid ?? 0;

/** The venues that count, one of each type: restaurant first, then City Hall and church. */
export const countedVenues = (data: Pick<PlannerData, "venues">) =>
  data.venues
    .filter((venue) => !venue.is_option)
    .sort(
      (left, right) =>
        VENUE_ORDER.indexOf(venueType(left)) - VENUE_ORDER.indexOf(venueType(right)) || left.id - right.id,
    );

/** The restaurant that counts: the one picked, or the first added. */
export const countedRestaurant = (data: Pick<PlannerData, "venues">): VenueChoice | undefined =>
  countedVenues(data).find((venue) => venueType(venue) === "restaurant");

/** Venues that aren't the one picked for their type, but were paid something. */
export const paidOptions = (data: Pick<PlannerData, "venues">) =>
  data.venues.filter((venue) => venue.is_option && paidShown(venue) > 0);
