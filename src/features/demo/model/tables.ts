/** The demo's tables, with the server's rules (src/features/seating/server). */
import { refuse } from "@/shared/errors";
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
    throw refuse(409, "onlyOneTable", { type: type === "parents" ? "parents" : "wedding party" });
  if (table.table_type === "wedding_party" && type !== "wedding_party") throw refuse(409, "weddingPartyStays");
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
  if (!isParty && number === WEDDING_PARTY_TABLE_NUMBER) throw refuse(409, "numberKept", { number });
  if (others.some((other) => other.table_number === number)) throw refuse(409, "numberTaken", { number });
  return number;
}

function capacityFor(store: DemoStore, table: DemoSeatingTable, type: TableType, chosen: unknown): number {
  const usual = type === table.table_type ? table.capacity : DEFAULT_TABLE_CAPACITY[type];
  const capacity = Number(chosen ?? usual);
  const people = seatsOf(seatedAt(store, table.id));
  if (capacity < table.capacity && capacity < people)
    throw refuse(409, "tableTooSmall", { number: table.table_number, people });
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
  if (seatsOf(party) > capacity) throw refuse(422, "weddingPartySeats", { seats: seatsOf(party) });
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

/** Adds tables that are all alike, as one change. */
export function addTables(store: DemoStore, body: Values): { added: number; change_id: number | null } {
  const { count, capacity } = body as { count: number; capacity: number };
  const tables = Array.from({ length: count }, () => newRow(store, "tables", { capacity }));
  const change_id = change(store, {
    action: "create",
    summary: `Added ${count} ${count === 1 ? "table" : "tables"} with ${capacity} seats each`,
    refs: tables.map((table): Ref => ["tables", table.id]),
    work: () => {
      for (const table of tables)
        put(store, ["tables", table.id], { ...table, table_number: firstFreeNumber(store.rows.tables) });
    },
  });
  return { added: count, change_id };
}

/** Adds a table like this one, with nobody at it. */
export function copyTable(store: DemoStore, id: number, { at }: Values) {
  const { table_type, capacity, plan_shape, plan_rotation } = get(store, "tables", id);
  ensureTypeAllowed(newRow(store, "tables", {}), table_type, store.rows.tables);
  const place = at as { x: number; y: number } | null | undefined;
  const table = newRow(store, "tables", {
    ...{ table_type, capacity, plan_shape, table_number: firstFreeNumber(store.rows.tables) },
    ...(place && { plan_rotation, plan_x: place.x, plan_y: place.y }),
  });
  const change_id = change(store, {
    action: "create",
    summary: `Added ${LISTS.tables.describe(table)}`,
    refs: [["tables", table.id]],
    work: () => put(store, ["tables", table.id], table),
  });
  return { table: summarize(store, table), change_id };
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
