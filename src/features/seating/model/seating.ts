import type { Guest, SeatingTable, ShownGuest } from "@/shared/domain/records";
import { matchesSearch } from "@/features/guests/model/guest-search";
import { isSpecialGuest } from "@/features/guests/model/pairs";
import { t, tn } from "@/shared/i18n";

/** The number a table shows ("Table 3"), chosen by the couple; older records fall back to the id. */
export const tableNumber = (table: { id: number; table_number?: unknown }): number =>
  Number(table.table_number ?? table.id);

/** "Table 3 · Roses", or "Table 3" for a table without a name. */
export const tableTitle = (
  table: Pick<SeatingTable, "id" | "table_number" | "name">,
  name: string | null = table.name ? table.name : null,
): string =>
  name ? `${t("Table {id}", { id: tableNumber(table) })} · ${name}` : t("Table {id}", { id: tableNumber(table) });

/** The title of the table with this id, as a guest's seat is shown. */
export const tableTitleById = (
  tables: SeatingTable[],
  id: unknown,
  name?: (table: SeatingTable) => string | null,
): string => {
  const table = tables.find((item) => item.id === Number(id));
  return table ? tableTitle(table, name ? name(table) : undefined) : t("Table {id}", { id: String(id) });
};

/** What a menu is counted by. */
export type Eater = Pick<Guest, "menu_type" | "children_count" | "children_menus">;

/** Children coming with a guest: not on the list, but each takes a seat. */
export const childrenOf = (guest: Pick<Guest, "children_count">): number => guest.children_count;
/** Seats a guest takes: themselves and their children, and none once they said no. */
export const seatsOf = (guest: Guest): number => (guest.rsvp_status === "no" ? 0 : 1 + childrenOf(guest));
/** Seats a group of guests takes. */
export const seatsFor = (guests: Guest[]): number => guests.reduce((sum, guest) => sum + seatsOf(guest), 0);

/** Seats taken at a table, and how many are left. */
export const seatsTaken = (guests: Guest[], tableId: number): number =>
  seatsFor(guests.filter((guest) => guest.table_id === tableId));
export const freeSeats = (guests: Guest[], { id, capacity }: SeatingTable): number => capacity - seatsTaken(guests, id);

/** A child's menu: the children's standard ("child") or vegetarian menu. */
export type ChildMenu = "child" | "vegetarian";
/** Each child's menu (the children's menu when none was chosen). */
export const childMenusOf = (guest: Eater): ChildMenu[] =>
  Array.from({ length: childrenOf(guest) }, (_, index) =>
    guest.children_menus[index] === "vegetarian" ? "vegetarian" : "child",
  );

export interface MenuCounts {
  /** Guests' standard and vegetarian menus. */
  standard: number;
  vegetarian: number;
  /** Children's standard menus. */
  child: number;
  /** Children's vegetarian menus. */
  childVegetarian: number;
}

/** The menus a group of guests needs, their children's included. */
export function menuCounts(guests: Eater[]): MenuCounts {
  const counts: MenuCounts = { standard: 0, vegetarian: 0, child: 0, childVegetarian: 0 };
  for (const guest of guests) {
    if (guest.menu_type === "vegetarian") counts.vegetarian++;
    else counts.standard++;
    for (const menu of childMenusOf(guest)) {
      if (menu === "vegetarian") counts.childVegetarian++;
      else counts.child++;
    }
  }
  return counts;
}

/** "2 children's standard menus, 1 vegetarian": what a guest's children eat. */
export function describeChildMenus(guest: Guest): string {
  const menus = childMenusOf(guest);
  const count = (menu: ChildMenu) => menus.filter((item) => item === menu).length;
  return [
    count("child") ? tn(count("child"), "{n} children's standard menu", "{n} children's standard menus") : null,
    count("vegetarian") ? t("{n} vegetarian", { n: count("vegetarian") }) : null,
  ]
    .filter(Boolean)
    .join(", ");
}

/** A guest together with their plus-one: they are always seated together. */
export interface Party {
  key: number;
  /** The guest whose table change moves the whole party. */
  holder: ShownGuest;
  /** Holder first, then their plus-one. */
  members: ShownGuest[];
  tableId: number | null;
  locked: boolean;
  declined: boolean;
  /** Children coming with the party. */
  children: number;
  /** Seats the party needs: guests and children. */
  seats: number;
}

/** "Ana & Dan": everyone in the party. */
export const partyNames = ({ members }: Party): string => members.map(({ name }) => name).join(" & ");

/** Whether a party that is coming still has no table. */
export const isWaiting = ({ tableId, declined }: Party): boolean => tableId === null && !declined;
export const seatsNeeded = (parties: Party[]): number => parties.reduce((sum, { seats }) => sum + seats, 0);

export type RsvpFilter = "all" | "yes" | "pending";

/** Parties with a member whose name matches, and one with this answer. */
export const matchingParties = (parties: Party[], query: string, rsvp: RsvpFilter): Party[] =>
  parties.filter(
    ({ members }) =>
      members.some(({ name }) => matchesSearch(name, query)) &&
      (rsvp === "all" || members.some(({ rsvp_status }) => rsvp_status === rsvp)),
  );

/** A guest and their plus-one as one party; whoever brought the plus-one holds it. */
function partyOf(guest: ShownGuest, partner: ShownGuest | undefined): Party {
  const isBrought = partner?.partner_id === guest.id && guest.partner_id === null;
  const holder = isBrought ? partner : guest;
  const members = [holder, isBrought ? guest : partner].filter((member) => member !== undefined);
  return {
    key: Math.min(...members.map((member) => member.id)),
    holder,
    members,
    tableId: holder.table_id,
    locked: members.some((member) => isSpecialGuest(member.guest_type)),
    declined: members.every((member) => member.rsvp_status === "no"),
    children: members.reduce((sum, member) => sum + childrenOf(member), 0),
    seats: seatsFor(members),
  };
}

/** Groups guests with their plus-ones, sorted by name. */
export function buildParties(guests: ShownGuest[]): Party[] {
  const byId = new Map(guests.map((guest) => [guest.id, guest]));
  const partnerOf = ({ id, partner_id }: ShownGuest) =>
    partner_id === null ? guests.find((other) => other.partner_id === id) : byId.get(partner_id);
  const seen = new Set<number>();
  const parties: Party[] = [];
  for (const guest of [...guests].sort((a, b) => a.name.localeCompare(b.name))) {
    if (seen.has(guest.id)) continue;
    const partner = partnerOf(guest);
    const party = partyOf(guest, partner && !seen.has(partner.id) ? partner : undefined);
    party.members.forEach((member) => seen.add(member.id));
    parties.push(party);
  }
  return parties;
}

/** People a group of guests brings: the guests on the list and their children. */
export interface PeopleCount {
  adults: number;
  children: number;
  /** Adults and children together: what counts as guests. */
  total: number;
}

export function countPeople(guests: Guest[]): PeopleCount {
  const children = guests.reduce((sum, guest) => sum + childrenOf(guest), 0);
  return { adults: guests.length, children, total: guests.length + children };
}

/** "12 adults · 3 children", or just "12 adults" without children. */
export function describePeople(people: PeopleCount): string {
  const adults = tn(people.adults, "{n} adult", "{n} adults");
  return people.children ? `${adults} · ${tn(people.children, "{n} child", "{n} children")}` : adults;
}

export type Place = "city_hall" | "church" | "restaurant";

export interface PlaceHeadcount {
  place: Place;
  /** Everyone asked to this place: the guests and their children. */
  invited: PeopleCount;
  coming: PeopleCount;
  awaiting: PeopleCount;
  notComing: PeopleCount;
}

const CEREMONY_FIELDS = {
  church: ["attends_church", "church_answer"],
  city_hall: ["attends_city_hall", "city_hall_answer"],
} as const;

/** A guest's answer for one place: yes, no, or not yet ("pending"); null when not invited there. */
export function answerFor(guest: Guest, place: Place): "yes" | "no" | "pending" | null {
  if (place === "restaurant")
    return guest.rsvp_status === "yes" || guest.rsvp_status === "no" ? guest.rsvp_status : "pending";
  const [invitedField, answerField] = CEREMONY_FIELDS[place];
  if (!guest[invitedField]) return null;
  const answer = guest[answerField];
  if (answer === "yes" || answer === "no") return answer;
  // The couple and godparents are at both ceremonies whether or not they answered.
  return isSpecialGuest(guest.guest_type) ? "yes" : "pending";
}

/**
 * How many people come to each place: the guests who said yes there and the
 * children they bring (children and a plus-one go wherever their guest goes).
 * City Hall and the church only when someone is invited there.
 */
export function placeHeadcounts(guests: Guest[]): PlaceHeadcount[] {
  return (["city_hall", "church", "restaurant"] as const)
    .map((place) => {
      const by = (wanted: "yes" | "no" | "pending" | "any") =>
        countPeople(
          guests.filter((guest) => {
            const answer = answerFor(guest, place);
            return answer !== null && (wanted === "any" || answer === wanted);
          }),
        );
      return { place, invited: by("any"), coming: by("yes"), awaiting: by("pending"), notComing: by("no") };
    })
    .filter((count) => count.place === "restaurant" || count.invited.adults > 0);
}
