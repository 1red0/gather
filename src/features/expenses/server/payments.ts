import type { Kysely, Selectable } from "kysely";
import { z } from "zod";

import { currentActor } from "@/server/actor";
import { type RowRef } from "@/server/audit/snapshots";
import type { Database } from "@/server/db/types";
import type { PaymentsTable } from "@/server/db/tables/expenses";
import { latestToday } from "@/shared/domain/dates";
import type { Currency } from "@/shared/domain/currency";
import type { PaidTable } from "@/shared/domain/enums";
import type { PaymentInput } from "@/shared/domain/schemas/payments";

import { detachFiles } from "@/features/attachments/server/attachment-rows";
import { refuse } from "@/shared/errors";
import { rateOn } from "./exchange-rates";

/*
 * What was paid for each venue, vendor and item. A payment keeps its own
 * currency and the EUR rate of its day, so its value in the item's currency
 * never moves afterwards: 1,250 RON paid on a day at 5.00 stays 250 EUR.
 */

type Executor = Kysely<Database>;
type PaymentRow = Selectable<PaymentsTable>;

/** A payment as the API returns it, under its item. */
export interface Payment {
  id: number;
  paid_on: string;
  amount: number;
  currency: Currency;
  /** RON for 1 EUR on that day; null while it isn't known yet. */
  rate: number | null;
  note: string | null;
}

const toApi = ({ id, paid_on, amount, currency, rate, note }: PaymentRow): Payment => ({
  id,
  paid_on,
  amount,
  currency,
  rate,
  note,
});

const storedPlan = z
  .array(z.object({ due_on: z.string(), amount: z.number(), note: z.string().nullable().catch(null) }))
  .catch([]);

/** The instalments still to pay as the API returns them: always a list. */
export function parsePlanned(value: unknown): z.infer<typeof storedPlan> {
  if (typeof value !== "string" || !value) return [];
  try {
    return storedPlan.parse(JSON.parse(value));
  } catch {
    return [];
  }
}

const paymentsOf = (db: Executor, table: PaidTable, itemId: number) =>
  db.selectFrom("payments").where("item_table", "=", table).where("item_id", "=", itemId);

/** The rate of each day, looked up once per day; days without one are left out. */
async function ratesFor(db: Executor, days: Iterable<string>): Promise<Map<string, number>> {
  const rates = new Map<string, number>();
  for (const day of new Set(days)) {
    const found = await rateOn(db, day);
    if (found) rates.set(day, found.rate);
  }
  return rates;
}

/**
 * Gives payments saved without a rate (moved over by the migration, or
 * entered while BNR could not be reached) the rate of their day. A view-only
 * account can't store it, so there it only shows in the answer.
 */
async function fillMissingRates(db: Executor, rows: PaymentRow[]): Promise<PaymentRow[]> {
  const missing = rows.filter((row) => row.rate == null);
  // Never inside a transaction: finding a rate may have to ask BNR.
  if (!missing.length || db.isTransaction) return rows;
  const rates = await ratesFor(
    db,
    missing.map((row) => row.paid_on),
  );
  if (!currentActor().readOnly) {
    for (const [day, rate] of rates) {
      await db.updateTable("payments").set({ rate }).where("paid_on", "=", day).where("rate", "is", null).execute();
    }
  }
  return rows.map((row) => (row.rate == null ? { ...row, rate: rates.get(row.paid_on) ?? null } : row));
}

/**
 * The rates an item is converted at, as its columns hold them: one for the
 * item and one for what is left to pay. Each is a chosen day with the rate of
 * that day; without a day (or with "today") there is no rate to keep.
 */
const RATE_COLUMNS = { rate_on: "rate", rest_rate_on: "rest_rate" } as const;
type RateDay = keyof typeof RATE_COLUMNS;
export type ChosenDays = Partial<Record<RateDay, string | null>>;
export type ItemRates = Partial<Record<RateDay, { day: string | null; rate: number | null }>>;

const rateDays = Object.keys(RATE_COLUMNS) as RateDay[];
const isDay = (value: unknown): value is string => typeof value === "string" && value !== "today";

/** The rates of the days chosen for an item. Called before the transaction opens, like ratesForPayments. */
export async function ratesForItem(db: Executor, chosen: ChosenDays): Promise<ItemRates> {
  const days = rateDays.filter((column) => chosen[column] !== undefined);
  const today = latestToday();
  if (days.some((column) => isDay(chosen[column]) && chosen[column] > today)) throw refuse(422, "rateInFuture");
  const rates = await ratesFor(db, days.map((column) => chosen[column]).filter(isDay));
  return Object.fromEntries(
    days.map((column) => [column, { day: chosen[column] ?? null, rate: rates.get(chosen[column] ?? "") ?? null }]),
  );
}

/** The rate columns to store: a day that didn't change keeps the rate it was saved with. */
export function rateChanges(chosen: ItemRates, existing: Record<string, unknown> = {}): Record<string, unknown> {
  const changes: Record<string, unknown> = {};
  for (const column of rateDays) {
    const next = chosen[column];
    if (!next || (existing[column] === next.day && (existing[RATE_COLUMNS[column]] != null || next.rate == null)))
      continue;
    changes[column] = next.day;
    changes[RATE_COLUMNS[column]] = next.rate;
  }
  return changes;
}

/** Like fillMissingRates, for items whose chosen day had no known rate when they were saved. */
export async function fillItemRates<T extends Record<string, unknown>>(
  db: Executor,
  table: PaidTable,
  rows: T[],
): Promise<T[]> {
  let filled = rows;
  for (const column of rateDays) {
    const rateColumn = RATE_COLUMNS[column];
    const isMissing = (row: T) => isDay(row[column]) && row[rateColumn] == null;
    const missing = filled.filter(isMissing);
    if (!missing.length || db.isTransaction) continue;
    const rates = await ratesFor(
      db,
      missing.map((row) => String(row[column])),
    );
    if (!currentActor().readOnly) {
      for (const [day, rate] of rates) {
        await db
          .updateTable(table)
          .set({ [rateColumn]: rate })
          .where(column, "=", day)
          .where(rateColumn, "is", null)
          .execute();
      }
    }
    filled = filled.map((row) =>
      isMissing(row) ? { ...row, [rateColumn]: rates.get(String(row[column])) ?? null } : row,
    );
  }
  return filled;
}

/** Payments by the item they were made for, oldest first. */
export type PaymentLookup = (table: PaidTable, itemId: number) => Payment[];

/** Loads payments in one query: every one, or only those of one item. */
export async function loadPayments(db: Executor, item?: { table: PaidTable; id: number }): Promise<PaymentLookup> {
  let query = db.selectFrom("payments").selectAll();
  if (item) query = query.where("item_table", "=", item.table).where("item_id", "=", item.id);
  const rows = await fillMissingRates(db, await query.orderBy("paid_on").orderBy("id").execute());
  const byItem = Map.groupBy(rows, (row) => `${row.item_table}:${row.item_id}`);
  return (table, itemId) => (byItem.get(`${table}:${itemId}`) ?? []).map(toApi);
}

/** The history references of an item's stored payments. */
export async function paymentRefs(db: Executor, table: PaidTable, itemId: number): Promise<RowRef[]> {
  const rows = await paymentsOf(db, table, itemId).select("id").execute();
  return rows.map(({ id }) => ({ table: "payments", id }));
}

/**
 * The rates a list of payments needs. Called before the transaction opens,
 * because it may have to ask BNR.
 */
export async function ratesForPayments(db: Executor, payments: PaymentInput[]): Promise<Map<string, number>> {
  const today = latestToday();
  if (payments.some((payment) => payment.paid_on > today)) throw refuse(422, "paymentInFuture");
  return ratesFor(
    db,
    payments.map((payment) => payment.paid_on),
  );
}

/**
 * Makes `payments` the item's whole list: new ones are added, changed ones
 * updated and the rest removed. A payment whose day didn't change keeps the
 * rate it was saved with. Returns the history references of the added ones.
 */
export async function replacePayments(
  db: Executor,
  { table, id: itemId }: { table: PaidTable; id: number },
  payments: PaymentInput[],
  rates: Map<string, number>,
): Promise<RowRef[]> {
  const stored = new Map((await paymentsOf(db, table, itemId).selectAll().execute()).map((row) => [row.id, row]));
  const kept = new Set<number>();
  const created: RowRef[] = [];
  for (const { id, ...values } of payments) {
    const rate = rates.get(values.paid_on) ?? null;
    if (id === undefined) {
      const row = await db
        .insertInto("payments")
        .values({ item_table: table, item_id: itemId, ...values, rate })
        .returning("id")
        .executeTakeFirstOrThrow();
      created.push({ table: "payments", id: row.id });
      continue;
    }
    const existing = stored.get(id);
    if (!existing || kept.has(id)) throw refuse(409, "paymentsChanged");
    kept.add(id);
    const sameDay = existing.paid_on === values.paid_on && existing.rate != null;
    await db
      .updateTable("payments")
      .set({ ...values, rate: sameDay ? existing.rate : rate })
      .where("id", "=", id)
      .execute();
  }
  const removed = [...stored.keys()].filter((id) => !kept.has(id));
  if (removed.length) {
    await detachFiles(db, table, itemId, removed);
    await db.deleteFrom("payments").where("id", "in", removed).execute();
  }
  return created;
}
