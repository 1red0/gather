/** The guests who are picked to be seated: one party, or several who go to a table together. */
import { t, tn } from "@/shared/i18n";

import { partyNames, seatsNeeded, tableTitleById, type Party } from "./seating";
import type { SeatingTable } from "@/shared/domain/records";

/** What picking the next one does: it takes the place of who was picked, is added to them, or swaps seats with them. */
export type Picking = "one" | "several" | "swap";

export interface PickedParties {
  /** The one who was picked first: it stays while others are added. */
  since: number;
  /** At least one. */
  parties: Party[];
  picking: Picking;
}

export const isPicked = (picked: PickedParties | null, { key }: Party): boolean =>
  picked?.parties.some((party) => party.key === key) === true;

/** Everyone picked once one more is; null when nobody is left. Picking somebody again lets go of them. */
export function withPicked(picked: PickedParties | null, party: Party, isAdding: boolean): PickedParties | null {
  const fresh: PickedParties = { since: party.key, parties: [party], picking: "one" };
  if (!picked) return fresh;
  const { parties, picking } = picked;
  const isIn = isPicked(picked, party);
  if (picking !== "several" && !isAdding) return isIn && parties.length === 1 ? null : fresh;
  const next = isIn ? parties.filter(({ key }) => key !== party.key) : [...parties, party];
  return next.length ? { ...picked, parties: next, picking: picking === "swap" ? "one" : picking } : null;
}

/** Those of them who aren't at this table yet. */
export const comingTo = (parties: Party[], tableId: number | null): Party[] =>
  parties.filter((party) => party.tableId !== tableId);

/** Whether everyone picked would find a chair at a table with so many free, and somebody would go there. */
export const wouldFit = (parties: Party[], tableId: number, free: number): boolean => {
  const coming = comingTo(parties, tableId);
  return coming.length > 0 && seatsNeeded(coming) <= free;
};

const peopleIn = (parties: Party[]): number => parties.reduce((sum, { members }) => sum + members.length, 0);

/** "Ana & Dan", or "5 guests" for several parties. */
export function namesOf(parties: Party[]): string {
  const [first] = parties;
  return first && parties.length === 1 ? partyNames(first) : tn(peopleIn(parties), "{n} guest", "{n} guests");
}

/** "Ana & Dan", or "5 guests picked". */
export const titleOf = (parties: Party[]): string =>
  parties.length === 1 ? namesOf(parties) : tn(peopleIn(parties), "{n} guest picked", "{n} guests picked");

/** Where they sit now, when that is one place, and the chairs that those without one need. */
export function whereNow(parties: Party[], tables: SeatingTable[]): string {
  const [first] = parties;
  const seats = seatsNeeded(parties);
  const needs =
    parties.length === 1
      ? tn(seats, "needs {n} seat", "needs {n} seats")
      : tn(seats, "they need {n} seat", "they need {n} seats");
  if (!first || parties.some(({ tableId }) => tableId !== first.tableId)) return needs;
  return first.tableId === null
    ? `${t("Not seated")} · ${needs}`
    : t("Now at {table}", { table: tableTitleById(tables, first.tableId) });
}
