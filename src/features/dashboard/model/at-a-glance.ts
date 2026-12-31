/** What someone who may only look comes for: the day's hours, a guest and their table, the menus. */
import { searchGuests } from "@/features/guests/model/guest-search";
import { menuCounts, tableTitle } from "@/features/seating/model/seating";
import { longDate, PLACE_NAME, type WeddingDates } from "@/shared/client/event-details";
import type { Guest, SeatingTable } from "@/shared/domain/records";
import { t, tn } from "@/shared/i18n";

/** More than this many, and typing one more letter is quicker than reading. */
const MOST_FOUND = 6;

export interface FoundGuest {
  guest: Guest;
  /** Their table in words; null while they have none. */
  table: string | null;
  /** The names of everyone else at that table. */
  mates: string[];
}

/** The guests with this name, each with who they sit with; nobody until something is typed. */
export function lookUpGuests(guests: Guest[], tables: SeatingTable[], query: string): FoundGuest[] {
  if (!query.trim()) return [];
  return searchGuests(guests, query)
    .slice(0, MOST_FOUND)
    .map((guest) => {
      const table = tables.find(({ id }) => id === guest.table_id);
      const isMate = (other: Guest) =>
        other.table_id === table?.id && other.id !== guest.id && other.rsvp_status !== "no";
      return {
        guest,
        table: table ? tableTitle(table) : null,
        mates: table ? guests.filter(isMate).map(({ name }) => name) : [],
      };
    });
}

/** Each ceremony with its day, when it isn't the wedding's, its hour and its place; empty without ceremonies. */
export function ceremonyLines({ event_date, church, city_hall }: WeddingDates): Array<{ name: string; text: string }> {
  return [
    { kind: "city_hall" as const, ...city_hall },
    { kind: "church" as const, ...church },
  ]
    .map(({ kind, date, time, location_name }) => ({
      name: t(PLACE_NAME[kind]),
      text: [date && date !== event_date ? longDate(date) : null, time ? t("at {time}", { time }) : null, location_name]
        .filter(Boolean)
        .join(" · "),
    }))
    .filter(({ text }) => text);
}

/** "42 standard, 3 vegetarian, 2 children's standard menus": what the kitchen makes for those who said yes. */
export function menusLine(confirmed: Guest[]): string {
  const { standard, vegetarian, child, childVegetarian } = menuCounts(confirmed);
  return [
    standard ? t("{n} standard", { n: standard }) : null,
    vegetarian ? t("{n} vegetarian", { n: vegetarian }) : null,
    child ? tn(child, "{n} children's standard menu", "{n} children's standard menus") : null,
    childVegetarian ? tn(childVegetarian, "{n} children's vegetarian menu", "{n} children's vegetarian menus") : null,
  ]
    .filter(Boolean)
    .join(", ");
}
