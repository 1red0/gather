import { countPeople } from "@/features/seating/model/seating";
import type { Guest, SeatingTable } from "@/shared/domain/records";

/** Who is coming, who isn't, and who has no table yet. Children count as people: they come with their parents. */
export function guestTotals(guests: Guest[], tables: SeatingTable[]) {
  const answered = (status: Guest["rsvp_status"]) => guests.filter((guest) => guest.rsvp_status === status);
  const tableIds = new Set(tables.map((table) => table.id));
  const confirmed = answered("yes");
  return {
    everyone: countPeople(guests),
    coming: countPeople(confirmed),
    notComing: countPeople(answered("no")),
    notReplied: countPeople(answered("pending")),
    confirmed,
    seated: guests.filter((guest) => guest.table_id != null),
    needsTable: countPeople(confirmed.filter((guest) => guest.table_id === null || !tableIds.has(guest.table_id))),
  };
}

export type GuestTotals = ReturnType<typeof guestTotals>;
