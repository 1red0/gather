import { findPartner, isCouple } from "@/features/guests/model/pairs";
import { rsvpLinkState } from "@/features/guests/model/rsvp-link-state";
import { hasGift } from "@/shared/domain/gifts";
import type { Guest, ShownGuest } from "@/shared/domain/records";
import { t } from "@/shared/i18n";

import { choices } from "./choices";
import type { Choice, ResourceKey } from "./resource-config";

/**
 * One filter of a list screen: a dropdown with "All …" plus its options.
 * To filter by a new property (e.g. the venues a guest attends), add an
 * entry to the list of that screen below; the screen picks it up.
 */
export interface ListFilter {
  /** Key of the chosen value in the filter state. */
  key: string;
  /** Visible name, e.g. "Side". */
  label: string;
  /** The empty choice, e.g. "All sides". */
  allLabel: string;
  /** The choices; may depend on the loaded records (e.g. which tables exist). */
  options: (records: ShownGuest[]) => Choice[];
  /** Whether a record matches the chosen value. */
  matches: (record: ShownGuest, value: string, records: ShownGuest[]) => boolean;
}

/** The chosen value of each filter; a missing or empty value means "all". */
export type FilterState = Record<string, string>;

/** Filter on a field holding a fixed value (guest_type, rsvp_status, ...). */
function fieldFilter(key: keyof Guest, label: string, allLabel: string, list: () => Choice[]): ListFilter {
  return { key, label, allLabel, options: list, matches: (record, value) => String(record[key]) === value };
}

/** Filter on whether a field has a value ("has a phone" / "no phone"). */
function presenceFilter(
  key: keyof Guest,
  { label, allLabel, yes, no }: { label: string; allLabel: string; yes: string; no: string },
  has: (record: ShownGuest) => boolean,
): ListFilter {
  return {
    key,
    label,
    allLabel,
    options: () => [
      ["yes", yes],
      ["no", no],
    ],
    matches: (record, value) => (value === "yes" ? has(record) : !has(record)),
  };
}

/** Table filter: each table that has guests, plus "Unassigned". */
const tableFilter = (): ListFilter => ({
  key: "table_id",
  label: t("Table"),
  allLabel: t("All tables"),
  options: (records) => {
    // Shown by the table's number (set on each guest by the list), kept apart by its id.
    const numbers = new Map(
      records
        .filter((record) => record.table_id != null)
        .map((record) => [record.table_id, Number(record.table_number ?? record.table_id)] as const),
    );
    const ids = [...numbers.keys()].sort((a, b) => Number(numbers.get(a)) - Number(numbers.get(b)));
    const options: Choice[] = ids.map((id) => [String(id), t("Table {id}", { id: Number(numbers.get(id)) })]);
    if (records.some((record) => record.table_id == null)) options.push(["unassigned", t("Unassigned")]);
    return options;
  },
  matches: (record, value) => (value === "unassigned" ? record.table_id == null : String(record.table_id) === value),
});

/** Alone, bringing a plus-one, or someone's plus-one (the list says "Comes with X" for both of a pair). */
const companyFilter = (): ListFilter => ({
  key: "company",
  label: t("Plus-one"),
  allLabel: t("With or without a plus-one"),
  options: () => [
    ["alone", t("Comes alone")],
    ["brings", t("Brings a plus-one")],
    ["is_plus_one", t("Is a plus-one")],
    ["from_link", t("Named on the RSVP link")],
  ],
  matches: (record, value, records) => {
    const partner = findPartner(record, records);
    if (value === "alone") return !partner;
    if (value === "from_link") return record.added_by_rsvp;
    if (!partner) return false;
    // The bride and groom are each other's partner: both count as bringing someone, neither as a plus-one.
    const brings = isCouple(record.guest_type) || record.partner_id === partner.id;
    return value === "brings" ? brings : !brings;
  },
});

/** Children: coming (they take seats) or not. */
const childrenFilter = (): ListFilter => ({
  key: "children",
  label: t("Children"),
  allLabel: t("With or without children"),
  options: () => [
    ["coming", t("Bringing children")],
    ["none", t("No children")],
  ],
  matches: (record, value) => {
    const coming = record.children_count > 0;
    return value === "coming" ? coming : !coming;
  },
});

/** Which ceremonies the guest comes to (everyone comes to the restaurant); one option per combination. */
const ceremonyFilter = (): ListFilter => ({
  key: "ceremonies",
  label: t("Ceremonies"),
  allLabel: t("Any ceremony"),
  options: () => [
    ["both", t("Church and City Hall")],
    ["church", t("Church, not City Hall")],
    ["city_hall", t("City Hall, not the church")],
    ["none", t("Restaurant only")],
  ],
  matches: (record, value) => {
    const church = value === "both" || value === "church";
    const hall = value === "both" || value === "city_hall";
    return record.attends_church === church && record.attends_city_hall === hall;
  },
});

/** Whether the guest has an RSVP link, and whether they answered through it. */
const rsvpLinkFilter = (): ListFilter => ({
  key: "rsvp_link",
  label: t("RSVP link"),
  allLabel: t("Any RSVP link state"),
  options: () => [
    ["none", t("No link yet")],
    ["sent", t("Link created, no online reply")],
    ["replied", t("Replied online")],
  ],
  matches: (record, value, records) => rsvpLinkState(record, records) === value,
});

/** Every filter of the guest list, in the order they are shown. Built per call so labels follow the language. */
export function guestFilters(): ListFilter[] {
  return [
    fieldFilter("guest_type", t("Type"), t("All guests"), () => choices("guest_type")),
    fieldFilter("guest_side", t("Side"), t("All sides"), () => choices("guest_side")),
    fieldFilter("rsvp_status", t("RSVP"), t("All RSVP answers"), () => choices("rsvp_status")),
    fieldFilter("menu_type", t("Menu"), t("All menus"), () => choices("menu_type")),
    tableFilter(),
    ceremonyFilter(),
    companyFilter(),
    childrenFilter(),
    presenceFilter(
      "phone",
      {
        label: t("Phone"),
        allLabel: t("With or without a phone"),
        yes: t("Has a phone number"),
        no: t("No phone number"),
      },
      ({ phone }) => Boolean(phone),
    ),
    presenceFilter(
      "gift_amount",
      {
        label: t("Gift"),
        allLabel: t("With or without a gift"),
        yes: t("Gift recorded"),
        no: t("No gift recorded"),
      },
      hasGift,
    ),
    rsvpLinkFilter(),
  ];
}

/** The records matching every chosen filter. */
export function applyFilters(records: ShownGuest[], filters: ListFilter[], state: FilterState): ShownGuest[] {
  const chosen = filters.flatMap((filter) => {
    const value = state[filter.key];
    return value ? [{ filter, value }] : [];
  });
  if (chosen.length === 0) return records;
  return records.filter((record) => chosen.every(({ filter, value }) => filter.matches(record, value, records)));
}

/** How many filters have a value chosen. */
export function activeFilterCount(filters: ListFilter[], state: FilterState): number {
  return filters.filter((filter) => state[filter.key]).length;
}

/** The filters of each list screen that has more than one; the others use their single category dropdown. */
export const LIST_FILTERS: Partial<Record<ResourceKey, () => ListFilter[]>> = {
  guests: guestFilters,
};
