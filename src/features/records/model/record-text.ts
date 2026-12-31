/** What a list column shows and is sorted by, in words. */
import type { Venue } from "@/shared/domain/records";

import type { ApiRecord } from "@/shared/client/api";
import { plainText } from "@/shared/client/format";
import { choiceLabel } from "./choices";

/** Fields holding fixed values (e.g. "guest_side": "bride"), shown as words; free text is shown as typed. */
const ENUM_FIELDS = {
  guest_side: "guest_side",
  menu_type: "menu_type",
  rsvp_status: "rsvp_status",
  drinks_price_mode: "drinks_price_mode",
  guest_type: "guest_type",
  table_type: "table_type",
  decoration_type: "decoration_type",
  attire_type: "attire_type",
  category: "other_expense_category",
  attire_category: "attire_category",
  booking_status: "booking_status",
} as const;

/** Label of a fixed value; the generic "type" column belongs to entertainment or photo + video. */
export function enumLabel(field: string, value: unknown): string | null {
  if (field === "type") {
    const label = choiceLabel("photo_video_type", value);
    return label !== plainText(value) ? label : choiceLabel("entertainment_type", value);
  }
  return field in ENUM_FIELDS ? choiceLabel(ENUM_FIELDS[field as keyof typeof ENUM_FIELDS], value) : null;
}

export const isEmpty = (value: unknown): boolean => value === null || value === undefined || value === "";
export const isPriceField = (field: string): boolean => field === "price" || field.startsWith("price_");

const numberOrNull = (value: unknown): number | null => (isEmpty(value) ? null : Number(value));
const count = (value: unknown): number => Number(value ?? 0);

/** A restaurant by its standard menu, a church or City Hall by its fees together. */
function venuePrice(record: ApiRecord): number | null {
  const fees = Array.isArray(record.fees) ? (record.fees as Venue["fees"]) : [];
  return fees.length ? fees.reduce((sum, fee) => sum + fee.amount, 0) : numberOrNull(record.price_menu_standard);
}

/** What a record is called where only one word fits: its name, or its kind when it was given none. */
export function recordName(record: ApiRecord, columns: ReadonlyArray<readonly [string, string]>): string {
  const named = ["name", "title", "description"].find((field) => !isEmpty(record[field]));
  if (named) return plainText(record[named]);
  return columns.map(([field]) => enumLabel(field, record[field])).find((kind) => kind !== null) ?? "";
}

/** Columns sorted by something other than the word or number of their own field. */
const SORTED_BY = new Map<string, (record: ApiRecord) => unknown>([
  ["venue_summary", (record) => record.name],
  ["table_id", (record) => numberOrNull(record.table_number ?? record.table_id)],
  ["venue_pricing", venuePrice],
  ["contact_summary", (record) => record.contact_email || record.contact_phone || record.contact_website],
  ["payment_status", (record) => count(record.amount_paid)],
  ["ceremonies", (record) => Number(Boolean(record.attends_church)) + Number(Boolean(record.attends_city_hall))],
  ["team_menus", (record) => count(record.team_menus_standard) + count(record.team_menus_vegetarian)],
  ["done", (record) => Boolean(record.done)],
]);
const NUMBER_FIELDS = new Set(["id", "capacity", "available_seats", "quantity"]);

/** What a column is sorted by: the words or number it shows, not the stored code. */
export function sortValue(record: ApiRecord, field: string): unknown {
  const sortedBy = SORTED_BY.get(field);
  if (sortedBy) return sortedBy(record);
  const value = record[field];
  if (NUMBER_FIELDS.has(field) || isPriceField(field)) return numberOrNull(value);
  return isEmpty(value) ? value : (enumLabel(field, value) ?? value);
}
