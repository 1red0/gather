/** The demo's tables, with the server's rules (src/features/seating/server). */
import {
  compareTables,
  DEFAULT_TABLE_CAPACITY,
  SINGLE_TABLE_TYPES,
  WEDDING_PARTY_TABLE_NUMBER,
  type TableType,
} from "@/shared/domain/enums";

import type { DemoGuest, DemoSeatingTable } from "./blank-rows";
import { LISTS } from "./demo-lists";
import { partyGuests, seatsOf } from "./pairs";
import { change, get, newRow, put, type DemoStore, type Ref, type Values } from "./store";

const seatedAt = ({ rows }: DemoStore, tableId: number) => rows.guests.filter((guest) => guest.table_id === tableId);
const guestRef = (guest: DemoGuest): Ref => ["guests", guest.id];

/** A table as the API answers with it: how full it is too. */
export function summarize(store: DemoStore, table: DemoSeatingTable) {
  const occupied = seatsOf(seatedAt(store, table.id));
  return { ...table, occupied, available_seats: Math.max(0, table.capacity - occupied) };
}

export const allTables = (store: DemoStore) =>
  [...store.rows.tables].sort(compareTables).map((table) => summarize(store, table));

function ensureTypeAllowed(table: DemoSeatingTable, type: TableType, others: DemoSeatingTable[]): void {
  if (SINGLE_TABLE_TYPES.includes(type) && others.some((other) => other.table_type === type))
    throw new Error(`Only one ${type === "parents" ? "parents" : "wedding party"} table is allowed`);
  if (table.table_type === "wedding_party" && type !== "wedding_party")
    throw new Error("The couple and godparents sit at the wedding party table, so it stays one");
}

function firstFreeNumber(others: DemoSeatingTable[]): number {
  let number = 2;
  while (others.some((other) => other.table_number === number)) number++;
  return number;
}

/** The number a table gets: the wedding party's is fixed, one that isn't chosen is the first free. */
function numberFor(type: TableType, chosen: number, others: DemoSeatingTable[]): number {
  const isParty = type === "wedding_party";
  const number = isParty ? WEDDING_PARTY_TABLE_NUMBER : chosen || firstFreeNumber(others);
  if (!isParty && number === WEDDING_PARTY_TABLE_NUMBER)
    throw new Error(`Table ${number} is kept for the wedding party table`);
  if (others.some((other) => other.table_number === number)) throw new Error(`Table ${number} already exists`);
  return number;
}

function capacityFor(store: DemoStore, table: DemoSeatingTable, type: TableType, chosen: unknown): number {
  const usual = type === table.table_type ? table.capacity : DEFAULT_TABLE_CAPACITY[type];
  const capacity = Number(chosen ?? usual);
  if (capacity < seatsOf(seatedAt(store, table.id)))
    throw new Error("Table capacity cannot be less than its assigned guest count");
  return capacity;
}

/** Changes a table, or adds one when there is no id. */
export function saveTable(store: DemoStore, id: number | null, body: Values) {
  const isNew = id === null;
  const table = isNew ? newRow(store, "tables", {}) : get(store, "tables", id);
  const type = (body.table_type ?? table.table_type) as TableType;
  const others = store.rows.tables.filter((other) => other.id !== table.id);
  ensureTypeAllowed(table, type, others);
  const capacity = capacityFor(store, table, type, body.capacity);
  const table_number = numberFor(type, Number(body.table_number ?? table.table_number), others);
  const party = type === "wedding_party" ? partyGuests(store) : [];
  if (seatsOf(party) > capacity)
    throw new Error(`The wedding party table needs at least ${seatsOf(party)} seats for the couple and godparents`);
  change(store, {
    action: isNew ? "create" : "update",
    summary: () => `${isNew ? "Added" : "Edited"} ${LISTS.tables.describe(table)}`,
    refs: [["tables", table.id], ...party.map(guestRef)],
    work: () => {
      for (const guest of party) guest.table_id = table.id;
      Object.assign(table, body, { table_type: type, capacity, table_number });
      if (isNew) put(store, ["tables", table.id], table);
    },
  });
  return summarize(store, table);
}

export function deleteTable(store: DemoStore, id: number) {
  const table = get(store, "tables", id);
  const seated = seatedAt(store, id);
  const unseated = seated.length ? `; ${seated.length} guest${seated.length === 1 ? "" : "s"} unseated` : "";
  change(store, {
    action: "delete",
    summary: `Deleted ${LISTS.tables.describe(table)}${unseated}`,
    refs: [["tables", id], ...seated.map(guestRef)],
    work: () => {
      for (const guest of seated) guest.table_id = null;
      put(store, ["tables", id], null);
    },
  });
  return { ok: true };
}
