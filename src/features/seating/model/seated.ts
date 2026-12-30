/** Who sits where on paper: the seating plan leaves out guests who declined. */
import {
  buildParties,
  childrenOf,
  countPeople,
  describeChildMenus,
  menuCounts,
  tableTitle,
  type Party,
} from "./seating";
import { compareTables } from "@/shared/domain/enums";
import type { Guest, SeatingTable } from "@/shared/domain/records";
import { t, tn } from "@/shared/i18n";
import { clean } from "@/shared/pdf/words";

export interface SeatedTable {
  table: SeatingTable;
  title: string;
  guests: Guest[];
}

export const titleOf = (table: SeatingTable): string => tableTitle(table, table.name ? clean(table.name) : null);

const attending = (party: Party) => party.members.filter((member) => member.rsvp_status !== "no");

export function seatingSummary(tables: SeatingTable[], guests: Guest[]) {
  const parties = buildParties(guests);
  const seated: SeatedTable[] = [...tables]
    .sort(compareTables)
    .map((table) => ({
      table,
      title: titleOf(table),
      guests: parties.filter((party) => party.tableId === table.id).flatMap(attending),
    }))
    .filter((entry) => entry.guests.length > 0);
  const unseated = parties.filter((party) => party.tableId == null && !party.declined).flatMap(attending);
  return { seated, unseated };
}

export const isPending = (guest: Guest): boolean => guest.rsvp_status === "pending";

/** How many of a table's menus are for people who haven't answered yet. */
function unsureMenus(guests: Guest[]): string {
  const { total } = countPeople(guests.filter(isPending));
  return total ? ` (${tn(total, "{n} menu not confirmed", "{n} menus not confirmed")})` : "";
}

/** The menus a table needs, its children's included, and how many of them aren't sure. */
export function menusOf(guests: Guest[]): string {
  const { standard, vegetarian, child, childVegetarian } = menuCounts(guests);
  const menus = [
    t("{standard} standard, {veg} vegetarian menus", { standard, veg: vegetarian }),
    child > 0 ? tn(child, "{n} children's standard menu", "{n} children's standard menus") : null,
    childVegetarian > 0
      ? tn(childVegetarian, "{n} children's vegetarian menu", "{n} children's vegetarian menus")
      : null,
  ]
    .filter(Boolean)
    .join(", ");
  return menus + unsureMenus(guests);
}

/** The guest's name, with the children who come with them (they have no name on the list). */
export function nameWithChildren(guest: Guest): string {
  const children = childrenOf(guest);
  if (!children) return clean(guest.name);
  return `${clean(guest.name)} + ${tn(children, "{n} child", "{n} children")} (${describeChildMenus(guest)})`;
}
