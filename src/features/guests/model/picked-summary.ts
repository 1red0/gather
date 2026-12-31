/** What the history says about a change to several guests, in the server's English (see translateSummary). */
import type { PickedChange } from "@/shared/domain/schemas/picked-guests";

export function pickedSummary(change: PickedChange, count: number, tableNumber: number | null): string {
  const people = `${count} ${count === 1 ? "guest" : "guests"}`;
  if ("rsvp_status" in change) return `Set RSVP of ${people} to ${change.rsvp_status}`;
  if ("guest_type" in change) return `Set the type of ${people} to ${change.guest_type}`;
  if ("guest_side" in change) return `Set the side of ${people} to ${change.guest_side}`;
  if ("table_id" in change)
    return tableNumber === null ? `Took ${people} off their tables` : `Seated ${people} at table ${tableNumber}`;
  const [invited, ceremony] =
    "attends_church" in change ? [change.attends_church, "church"] : [change.attends_city_hall, "City Hall"];
  return invited ? `Added ${people} to the ${ceremony} list` : `Took ${people} off the ${ceremony} list`;
}
