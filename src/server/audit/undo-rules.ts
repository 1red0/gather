import { SINGLE_TABLE_TYPES, type TableType } from "@/shared/domain/enums";
import { refuse } from "@/shared/errors";

import { type AuditedTable, type Executor, type Row, type Snapshot, untyped } from "./snapshots";

/*
 * What has to stay true once a change is undone. A row can be as the change
 * left it and still not go back: its number, its plus-one or its table may
 * have become someone else's, or be gone, without the row itself changing.
 */

type Rows = Map<number, Row>;

async function rowsOf(db: Executor, table: AuditedTable): Promise<Rows> {
  const rows: Row[] = await untyped(db).selectFrom(table).selectAll().execute();
  return new Map(rows.map((row) => [Number(row.id), row]));
}

/** The rows of a table once the ones from `before` are back. */
function onceUndone(now: Rows, table: AuditedTable, before: Snapshot[]): Rows {
  const rows = new Map(now);
  for (const snap of before.filter((one) => one.table === table)) {
    if (snap.row) rows.set(snap.id, { ...rows.get(snap.id), ...snap.row, id: snap.id });
    else rows.delete(snap.id);
  }
  return rows;
}

/** The rows that come back in a table. */
const comingBack = (before: Snapshot[], table: AuditedTable): Row[] =>
  before.flatMap((snap) => (snap.table === table && snap.row ? [{ ...snap.row, id: snap.id }] : []));

const text = (value: unknown): string => (typeof value === "string" ? value : "");

/** Everyone this guest is linked to, in either direction. */
const linkedTo = (guests: Rows, id: number): number[] => {
  const own = guests.get(id)?.partner_id;
  const holders = [...guests.values()].filter((guest) => guest.partner_id === id).map((guest) => Number(guest.id));
  return [...new Set([...(typeof own === "number" ? [own] : []), ...holders])];
};

const isCouple = (guest: Row | undefined) => guest?.guest_type === "bride" || guest?.guest_type === "groom";

/** Whether each of the two would bring the other, which only the bride and groom do. */
const bringEachOther = (guests: Rows, id: number, other: number): boolean =>
  !isCouple(guests.get(id)) && guests.get(id)?.partner_id === other && guests.get(other)?.partner_id === id;

/** Whether two who come together have another table or answer each. */
function areApart(guests: Rows, id: number, other: number): boolean {
  const [one, two] = [guests.get(id), guests.get(other)];
  if (!one || !two || !linkedTo(guests, id).includes(other)) return false;
  return one.table_id !== two.table_id || one.rsvp_status !== two.rsvp_status;
}

/** Nobody gets a second plus-one, and a pair keeps one table and one answer. */
function checkPairs(now: Rows, then: Rows, touched: number[]): void {
  const nameOf = (id: number) => text(then.get(id)?.name);
  for (const id of new Set(touched.flatMap((guest) => [guest, ...linkedTo(then, guest)]))) {
    const others = linkedTo(then, id);
    const extra = others.find((other) => bringEachOther(then, id, other) || linkedTo(now, id).includes(other));
    if (extra !== undefined && (others.length > 1 || bringEachOther(then, id, extra)))
      throw refuse(409, "pairedSince", { name: nameOf(id), partner: nameOf(extra) });
    const changed = others.find((other) => areApart(then, id, other) && !areApart(now, id, other));
    if (changed !== undefined)
      throw refuse(409, "namedChangedSince", { name: nameOf(touched.includes(changed) ? id : changed) });
  }
}

/** Two tables never have the same number, and there is one table for the couple and one for the parents. */
function checkTables(then: Rows, back: Row[]): void {
  for (const table of back) {
    const others = [...then.values()].filter((other) => Number(other.id) !== Number(table.id));
    const type = table.table_type as TableType;
    if (SINGLE_TABLE_TYPES.includes(type) && others.some((other) => other.table_type === type))
      throw refuse(409, type === "parents" ? "parentsTableSince" : "weddingTableSince");
    if (others.some((other) => other.table_number === table.table_number))
      throw refuse(409, "numberTakenSince", { number: Number(table.table_number) });
  }
}

/** A deleted row as it last was, from the change that deleted it. */
async function lastSeen(db: Executor, table: AuditedTable, id: number): Promise<Row | null> {
  const entry = await db
    .selectFrom("audit_log")
    .select("before_rows")
    .where("entity", "=", table)
    .where("entity_id", "=", id)
    .orderBy("id", "desc")
    .limit(1)
    .executeTakeFirst();
  const before = entry ? (JSON.parse(entry.before_rows) as Snapshot[]) : [];
  return before.find((snap) => snap.table === table && snap.id === id)?.row ?? null;
}

/** Guests go back only to a table that is still there. */
async function checkSeats(db: Executor, tables: Rows, guests: Row[]): Promise<void> {
  const gone = guests.map((guest) => guest.table_id).find((id) => typeof id === "number" && !tables.has(id));
  if (typeof gone !== "number") return;
  const table = await lastSeen(db, "tables", gone);
  throw table
    ? refuse(409, "tableDeletedSince", { number: Number(table.table_number ?? gone) })
    : refuse(409, "goneReference");
}

/** The columns of event_details that say where the wedding takes place. */
export const PLACE_COLUMNS = ["venue_id", "church_venue_id", "city_hall_venue_id"] as const;

/** The event goes back only to venues that are still there. */
async function checkPlaces(db: Executor, before: Snapshot[]): Promise<void> {
  const [event] = comingBack(before, "event_details");
  if (!event) return;
  const venues = onceUndone(await rowsOf(db, "venues"), "venues", before);
  const gone = PLACE_COLUMNS.map((column) => event[column]).find((id) => typeof id === "number" && !venues.has(id));
  if (typeof gone !== "number") return;
  const name = text((await lastSeen(db, "venues", gone))?.name);
  throw name ? refuse(409, "venueDeletedSince", { name }) : refuse(409, "goneReference");
}

/** Refuses to bring back rows that no longer fit with the rest of the plan, and says why. */
export async function checkFits(db: Executor, before: Snapshot[]): Promise<void> {
  await checkPlaces(db, before);
  const [guestsBack, tablesBack] = [comingBack(before, "guests"), comingBack(before, "tables")];
  if (!guestsBack.length && !tablesBack.length) return;
  const tables = onceUndone(await rowsOf(db, "tables"), "tables", before);
  checkTables(tables, tablesBack);
  if (!guestsBack.length) return;
  await checkSeats(db, tables, guestsBack);
  const guests = await rowsOf(db, "guests");
  checkPairs(
    guests,
    onceUndone(guests, "guests", before),
    guestsBack.map((guest) => Number(guest.id)),
  );
}
