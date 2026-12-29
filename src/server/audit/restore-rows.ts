import { sql } from "kysely";

import { todayInRomania } from "@/shared/domain/dates";
import { PAID_TABLES } from "@/shared/domain/enums";

import {
  AUDITED_TABLES,
  type AuditedTable,
  type Executor,
  type Row,
  type RowRef,
  type Snapshot,
  untyped,
} from "./snapshots";

/** Guests come last in AUDITED_TABLES, because they reference tables and each other. */
const order = (snap: Snapshot) => AUDITED_TABLES.indexOf(snap.table);

async function setPartner(db: Executor, guestId: number, partnerId: unknown): Promise<void> {
  await untyped(db).updateTable("guests").set({ partner_id: partnerId }).where("id", "=", guestId).execute();
}

/** Writes a row as it was, a guest without their pair; true when it had to be made anew. */
async function writeRow(db: Executor, { table, id }: RowRef, row: Row): Promise<boolean> {
  const values = { ...row, id, ...(table === "guests" ? { partner_id: null } : {}) };
  const exists = await untyped(db).selectFrom(table).select("id").where("id", "=", id).executeTakeFirst();
  if (exists) await untyped(db).updateTable(table).set(values).where("id", "=", id).execute();
  else await untyped(db).insertInto(table).values(values).execute();
  return !exists;
}

/**
 * An item deleted before payments had rows of their own comes back with its
 * old "paid so far" as one payment, like the ones the migration moved over.
 */
async function restoreOldPayment(db: Executor, { table, id, row }: Snapshot): Promise<RowRef[]> {
  const item_table = PAID_TABLES.find((paid) => paid === table);
  const amount = Number(row?.amount_paid);
  if (!item_table || !row || "currency" in row || !(amount > 0)) return [];
  const payment = await db
    .insertInto("payments")
    .values({ item_table, item_id: id, paid_on: todayInRomania(), amount, currency: "RON", rate: null, note: null })
    .returning("id")
    .executeTakeFirstOrThrow();
  return [{ table: "payments", id: payment.id }];
}

/** PostgreSQL's next id of a table, after rows came back with their old ones. */
async function moveIdsOn(db: Executor, table: AuditedTable): Promise<void> {
  await sql`SELECT setval(pg_get_serial_sequence(${table}, 'id'), COALESCE((SELECT MAX(id) FROM ${sql.table(table)}), 0) + 1, false)`.execute(
    db,
  );
}

/** Writes the rows as they were; returns the ones that had to be made anew. */
async function writeRows(db: Executor, wanted: Snapshot[]): Promise<Snapshot[]> {
  const inserted: Snapshot[] = [];
  for (const snap of wanted) if (snap.row && (await writeRow(db, snap, snap.row))) inserted.push(snap);
  return inserted;
}

const isGuest = (snap: Snapshot) => snap.table === "guests" && snap.row !== null;

/**
 * Turns the rows that are there now (`current`, of which the change `created`
 * some) back into the ones from `before`. Returns the payments it had to add.
 */
export async function restoreRows(
  db: Executor,
  { current, created, before }: { current: Snapshot[]; created: Snapshot[]; before: Snapshot[] },
  dialect: "sqlite" | "postgres",
): Promise<RowRef[]> {
  // Pairs are taken apart first, so guests can be removed or rewritten in any order.
  for (const { id } of current.filter(isGuest)) await setPartner(db, id, null);
  for (const { table, id } of created.toReversed().sort((a, b) => order(b) - order(a)))
    await untyped(db).deleteFrom(table).where("id", "=", id).execute();

  const inserted = await writeRows(
    db,
    before.toSorted((a, b) => order(a) - order(b)),
  );
  const payments: RowRef[] = [];
  for (const snap of inserted) payments.push(...(await restoreOldPayment(db, snap)));
  for (const { id, row } of before.filter(isGuest)) await setPartner(db, id, row?.partner_id ?? null);
  const refilled = dialect === "postgres" ? new Set(inserted.map((snap) => snap.table)) : [];
  for (const table of refilled) await moveIdsOn(db, table);
  return payments;
}
