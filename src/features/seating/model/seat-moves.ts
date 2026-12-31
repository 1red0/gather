import type { SeatingTable, ShownGuest } from "@/shared/domain/records";
import { t, tn } from "@/shared/i18n";

import { freeSeats, tableTitle, type Party } from "./seating";

/** The tables, and everyone who may sit at them. */
export interface Seats {
  tables: SeatingTable[];
  guests: ShownGuest[];
}

/** Why so many people can't sit at a table, or null when they can. `leaving`: how many go from there at the same time. */
export function noRoomText(needed: number, tableId: number, { tables, guests }: Seats, leaving = 0): string | null {
  const table = tables.find(({ id }) => id === tableId);
  const free = table ? freeSeats(guests, table) + leaving : 0;
  if (free >= needed || (table && leaving >= needed)) return null;
  return t("{table} has {free}; this needs {n}.", {
    table: table ? tableTitle(table) : t("That table"),
    free: tn(Math.max(0, free), "{n} free seat", "{n} free seats"),
    n: needed,
  });
}

/** Whether two parties sit in different places, and may leave them. */
export const canTrade = (one: Party, other: Party): boolean =>
  one.tableId !== other.tableId && !one.locked && !other.locked;

/** Why two parties can't have each other's table, or null when they can. */
export function noSwapText(one: Party, other: Party, seats: Seats): string | null {
  const comes = (party: Party, instead: Party) =>
    instead.tableId === null ? null : noRoomText(party.seats, instead.tableId, seats, instead.seats);
  return comes(one, other) ?? comes(other, one);
}

/** Those without a table who still fit at this one. */
export const fittingParties = (parties: Party[], table: SeatingTable, guests: ShownGuest[]): Party[] => {
  const free = freeSeats(guests, table);
  return parties.filter(
    ({ tableId, declined, locked, seats }) => tableId === null && !declined && !locked && seats <= free,
  );
};
