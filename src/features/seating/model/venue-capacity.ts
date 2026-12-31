/** Whether the people on the list fit in a venue. Children take a place too. */
import type { Guest, Venue } from "@/shared/domain/records";

import { countPeople } from "./seating";

export interface TooFewPlaces {
  capacity: number;
  /** Who said yes. */
  coming: number;
  /** Everyone on the list, whatever they answered. */
  invited: number;
  /** More said yes than fit; otherwise it only happens if those who haven't answered come too. */
  isOver: boolean;
}

/** What to warn about; null while everyone who may still come fits, or the venue has no capacity entered. */
export function tooFewPlaces({ capacity }: Pick<Venue, "capacity">, guests: Guest[]): TooFewPlaces | null {
  if (capacity === null) return null;
  const answered = (status: Guest["rsvp_status"]) =>
    countPeople(guests.filter((guest) => guest.rsvp_status === status)).total;
  const coming = answered("yes");
  if (coming + answered("pending") <= capacity) return null;
  return { capacity, coming, invited: countPeople(guests).total, isOver: coming > capacity };
}
