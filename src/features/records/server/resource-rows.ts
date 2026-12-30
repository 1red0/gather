import type { Kysely } from "kysely";

import { fillItemRates, loadPayments, parsePlanned, type PaymentLookup } from "@/features/expenses/server/payments";
import { type Database, getDb } from "@/server/db";
import type { AnyDb } from "@/server/db/any-db";
import { DEFAULT_BOOKING, PAID_TABLES, type PaidTable } from "@/shared/domain/enums";
import { refuse } from "@/shared/errors";

import type { SimpleResource, SimpleTable } from "./resources";

// The table is chosen at runtime, so the shared handlers use an untyped view of the database.
export const anyDb = async () => (await getDb()) as unknown as AnyDb;

export const tableOf = (resource: { table: SimpleTable }) => resource.table as string;

/** The audit helpers are typed against the real schema. */
export const typed = (db: AnyDb) => db as unknown as Kysely<Database>;

/** The resource's table when its rows cost money and list payments; null for the rest (tasks). */
export const paidTable = (resource: { table: SimpleTable }): PaidTable | null =>
  PAID_TABLES.find((table) => table === resource.table) ?? null;

/** A row as the API returns it, with its payments when it can have any. */
export function shapeRow(
  resource: Pick<SimpleResource, "table" | "toApi">,
  row: Record<string, unknown>,
  payments: PaymentLookup | null,
) {
  const shaped: Record<string, unknown> = resource.toApi ? resource.toApi(row) : { ...row };
  const table = paidTable(resource);
  if (!table || !payments) return shaped;
  // `amount_paid` is what was paid before payments had rows of their own.
  const { amount_paid: _before, ...rest } = shaped;
  const planned_payments = parsePlanned(rest.planned_payments);
  const booking = "booking_status" in rest && { booking_status: rest.booking_status ?? DEFAULT_BOOKING };
  return { ...rest, ...booking, planned_payments, payments: payments(table, Number(row.id)) };
}

/** One row as the API returns it. */
export async function shape(
  db: Kysely<Database>,
  resource: Pick<SimpleResource, "table" | "toApi">,
  row: Record<string, unknown>,
) {
  const table = paidTable(resource);
  if (!table) return shapeRow(resource, row, null);
  const [filled = row] = await fillItemRates(db, table, [row]);
  return shapeRow(resource, filled, await loadPayments(db, { table, id: Number(row.id) }));
}

export async function findById(db: AnyDb, resource: SimpleResource, id: number) {
  const row = await db.selectFrom(tableOf(resource)).selectAll().where("id", "=", id).executeTakeFirst();
  if (!row) throw refuse(404, resource.missing);
  return row as Record<string, unknown>;
}

/** One record, shaped for the API. */
export async function getRecord(db: Kysely<Database>, resource: SimpleResource, id: number) {
  return shape(db, resource, await findById(db, resource, id));
}

/**
 * One page of a resource's records (of one type, when asked for), shaped for
 * the API, oldest first. A caller listing several resources loads the payments
 * once and passes them.
 */
export async function listResource(
  db: Kysely<Database>,
  resource: SimpleResource,
  { offset, limit, type }: { offset: number; limit: number; type?: string },
  payments: Promise<PaymentLookup> | null = paidTable(resource) && loadPayments(db),
) {
  const all = (db as unknown as AnyDb).selectFrom(tableOf(resource)).selectAll();
  const wanted = resource.filter && type !== undefined ? all.where(resource.filter.column, "=", type) : all;
  const [stored, lookup] = await Promise.all([wanted.orderBy("id").offset(offset).limit(limit).execute(), payments]);
  const table = paidTable(resource);
  const rows = table ? await fillItemRates(db, table, stored) : stored;
  return rows.map((row) => shapeRow(resource, row, lookup));
}
