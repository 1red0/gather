/**
 * Turns the rows of the Python version's SQLite database into this one's. It
 * stored enum values by name (e.g. "BRIDE", "GUESTS_10"); they become the
 * lowercase API values.
 */
import type BetterSqlite3 from "better-sqlite3";

import {
  ATTIRE_TYPES,
  compareTables,
  DECORATION_TYPES,
  DRINKS_PRICE_MODES,
  ENTERTAINMENT_TYPES,
  GUEST_SIDES,
  GUEST_TYPES,
  MAX_TABLE_SEATS,
  MENU_TYPES,
  MIN_TABLE_SEATS,
  PHOTO_VIDEO_TYPES,
  RSVP_STATUSES,
  TABLE_TYPES,
  WEDDING_PARTY_TABLE_NUMBER,
} from "@/shared/domain/enums";
import { itemAt } from "@/shared/item-at";

type Row = Record<string, unknown>;
type Value = string | number | null | undefined;

/** Where what goes wrong with a row is kept: a problem stops the import, a note only says what was left out. */
export interface Findings {
  problems: string[];
  notes: string[];
}

const isGiven = (value: unknown): value is string | number => value != null && value !== "";
const text = (value: unknown) => (isGiven(value) ? String(value) : null);
const num = (value: unknown) => (isGiven(value) ? Number(value) : null);
const contact = (row: Row) => ({
  contact_email: text(row.contact_email),
  contact_phone: text(row.contact_phone),
  contact_website: text(row.contact_website),
});

/** Reads the enum columns of one of the old tables. */
function enumReader(table: string, { problems }: Findings) {
  return <T extends string>(
    row: Row,
    column: string,
    allowed: readonly T[],
    aliases: Partial<Record<string, T>> = {},
  ): T => {
    const raw = String((row[column] as Value) ?? "");
    const value = raw.toLowerCase();
    const found = aliases[value] ?? allowed.find((name) => name === value);
    if (!found) problems.push(`${table} #${Number(row.id)}: unknown ${column} "${raw}"`);
    return found ?? itemAt(allowed, 0);
  };
}

function convertTables(rows: Row[], findings: Findings) {
  const read = enumReader("tables", findings);
  const tables = rows.map((row) => {
    const id = Number(row.id);
    const capacity = Number(row.capacity);
    if (!Number.isInteger(capacity) || capacity < MIN_TABLE_SEATS || capacity > MAX_TABLE_SEATS)
      findings.problems.push(
        `tables #${id}: a table has ${MIN_TABLE_SEATS} to ${MAX_TABLE_SEATS} seats, found ${capacity}`,
      );
    // Older versions had 8 and 10 seat guest tables; now one type of 2 to 15 seats.
    const table_type = read(row, "table_type", TABLE_TYPES, { guests_8: "guests", guests_10: "guests" });
    return { id, table_number: 0, name: text(row.name), table_type, capacity };
  });
  // Numbers as the app gives them: the wedding party table 1, the rest from 2 in list order.
  const others = tables.filter((table) => table.table_type !== "wedding_party").sort(compareTables);
  const numbers = new Map(others.map(({ id }, index) => [id, WEDDING_PARTY_TABLE_NUMBER + 1 + index]));
  return tables.map((table) => ({ ...table, table_number: numbers.get(table.id) ?? WEDDING_PARTY_TABLE_NUMBER }));
}

function convertVenues(rows: Row[], findings: Findings) {
  const read = enumReader("venues", findings);
  return rows.map((row) => ({
    id: Number(row.id),
    name: String(row.name),
    address: text(row.address),
    ...contact(row),
    capacity: num(row.capacity),
    price_menu_standard: num(row.price_menu_standard),
    price_menu_vegetarian: num(row.price_menu_vegetarian),
    price_drinks: num(row.price_drinks),
    drinks_price_mode: read(row, "drinks_price_mode", DRINKS_PRICE_MODES, { per_person: "fixed_per_person" }),
  }));
}

function convertDecorations(rows: Row[], findings: Findings) {
  const read = enumReader("decorations", findings);
  return rows.map((row) => ({
    id: Number(row.id),
    name: String(row.name),
    description: text(row.description),
    price: num(row.price),
    quantity: num(row.quantity),
    decoration_type: read(row, "decoration_type", DECORATION_TYPES),
  }));
}

/** What attire, entertainment and photo + video have in common. */
const pricedItem = (row: Row) => ({
  id: Number(row.id),
  description: text(row.description),
  price: num(row.price),
});

function convertAttires(rows: Row[], findings: Findings) {
  const read = enumReader("attires", findings);
  return rows.map((row) => ({ ...pricedItem(row), attire_type: read(row, "attire_type", ATTIRE_TYPES) }));
}

function convertEntertainments(rows: Row[], findings: Findings) {
  const read = enumReader("entertainments", findings);
  return rows.map((row) => ({ ...pricedItem(row), type: read(row, "type", ENTERTAINMENT_TYPES) }));
}

function convertPhotoVideos(rows: Row[], findings: Findings) {
  const read = enumReader("photo_videos", findings);
  return rows.map((row) => ({ ...pricedItem(row), ...contact(row), type: read(row, "type", PHOTO_VIDEO_TYPES) }));
}

function convertGuests(rows: Row[], tableIds: Set<number>, findings: Findings) {
  const read = enumReader("guests", findings);
  const guestIds = new Set(rows.map((row) => Number(row.id)));
  /** The record a guest points at, unless it is gone. */
  const existing = (row: Row, column: "table_id" | "partner_id", ids: Set<number>) => {
    const id = num(row[column]);
    if (id === null || ids.has(id)) return id;
    findings.notes.push(`guests #${Number(row.id)}: ${column} ${id} no longer exists; left empty`);
    return null;
  };
  return rows.map((row) => ({
    id: Number(row.id),
    name: String(row.name),
    guest_type: read(row, "guest_type", GUEST_TYPES),
    guest_side: read(row, "guest_side", GUEST_SIDES),
    phone: text(row.phone),
    partner_id: existing(row, "partner_id", guestIds),
    plus_one: Number(row.plus_one) ? 1 : 0,
    rsvp_status: read(row, "rsvp_status", RSVP_STATUSES),
    table_id: existing(row, "table_id", tableIds),
    menu_type: read(row, "menu_type", MENU_TYPES),
  }));
}

/** Everything the old database holds, ready to be written, and what is wrong with it. */
export function convert(source: BetterSqlite3.Database) {
  const findings: Findings = { problems: [], notes: [] };
  /** A table's rows; none when that version didn't have it yet. */
  const rowsOf = (table: string): Row[] => {
    const exists = source.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table);
    return exists ? (source.prepare(`SELECT * FROM "${table}" ORDER BY id`).all() as Row[]) : [];
  };
  const tables = convertTables(rowsOf("tables"), findings);
  const data = {
    tables,
    venues: convertVenues(rowsOf("venues"), findings),
    attires: convertAttires(rowsOf("attires"), findings),
    decorations: convertDecorations(rowsOf("decorations"), findings),
    entertainments: convertEntertainments(rowsOf("entertainments"), findings),
    photo_videos: convertPhotoVideos(rowsOf("photo_videos"), findings),
    guests: convertGuests(rowsOf("guests"), new Set(tables.map((table) => table.id)), findings),
  };
  return { data, ...findings };
}

export type LegacyData = ReturnType<typeof convert>["data"];
