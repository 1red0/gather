import { api, listAll, type ApiRecord } from "@/shared/client/api";
import type { VenueParty } from "@/features/expenses/model/payment-report";
import { partnerLabel } from "@/features/guests/model/pairs";
import { type ResourceKey } from "./resource-config";
import { tableNumber } from "@/features/seating/model/seating";
import { markOptions, pickedVenues, type EventVenues } from "@/features/expenses/model/venue-choice";
import type { PlannerData, SeatingTable, ShownGuest, Task } from "@/shared/domain/records";

/** What a list's page shows: its records, and for the venues who a restaurant's bill depends on. */
export interface ListData {
  records: ApiRecord[];
  party?: VenueParty;
  /** The venues picked on the Event page. */
  picked?: number[];
}

/** Each guest with who their plus-one is and the number of their table, to show and to search by. */
async function guestList(): Promise<ShownGuest[]> {
  const [guests, tables] = await Promise.all([listAll("guests"), listAll("tables")]);
  const numbers = new Map(tables.map((table: SeatingTable) => [table.id, tableNumber(table)]));
  return guests.map((guest) => ({
    ...guest,
    partner_label: partnerLabel(guest, guests),
    table_number: guest.table_id === null ? null : (numbers.get(guest.table_id) ?? guest.table_id),
  }));
}

/** The venues, those that don't count marked as options, with who comes and which vendor teams the restaurant feeds. */
async function venueList(): Promise<ListData> {
  const [{ venues, guests, entertainments, "photo-videos": photoVideos }, event] = await Promise.all([
    api<PlannerData>("/api/v1/overview"),
    api<EventVenues>("/api/v1/event"),
  ]);
  const picked = pickedVenues(event);
  return {
    records: markOptions(venues, picked),
    picked: Object.values(picked).filter((id) => id !== null),
    party: { guests, entertainments, "photo-videos": photoVideos },
  };
}

const LAST = "9999";

/** Open tasks first, the soonest due first; tasks without a day after those with one. */
export const byUrgency = (a: Task, b: Task): number =>
  Number(a.done) - Number(b.done) || (a.due_date ?? LAST).localeCompare(b.due_date ?? LAST) || a.id - b.id;

/** Everything the page of a list needs. */
export async function loadList(key: ResourceKey): Promise<ListData> {
  if (key === "guests") return { records: await guestList() };
  if (key === "venues") return venueList();
  if (key === "tasks") return { records: (await listAll("tasks")).sort(byUrgency) };
  return { records: await listAll(key) };
}
