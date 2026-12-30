import type { AnyDb } from "@/server/db/any-db";
import type { Kysely } from "kysely";

import { attachmentRefs, detachFiles } from "@/features/attachments/server/attachment-rows";
import {
  type ChosenDays,
  paymentRefs,
  rateChanges,
  ratesForItem,
  ratesForPayments,
  replacePayments,
} from "@/features/expenses/server/payments";
import { audited } from "@/server/audit/record";
import type { RowRef } from "@/server/audit/snapshots";
import type { Database } from "@/server/db";
import type { PaidTable } from "@/shared/domain/enums";
import { addsUnpricedPayment, addsUnpricedPlan } from "@/shared/domain/price";
import type { PaymentInput } from "@/shared/domain/schemas/payments";
import { refuse } from "@/shared/errors";

import { anyDb, findById, paidTable, shape, tableOf, typed } from "./resource-rows";
import type { SimpleResource } from "./resources";

type Values = Record<string, unknown>;

/** The history references of what an item holds: its payments and receipts. */
async function paidRefs(db: Kysely<Database>, table: PaidTable, id: number): Promise<RowRef[]> {
  return [...(await paymentRefs(db, table, id)), ...(await attachmentRefs(db, table, id))];
}

/** Refuses new payments, made or planned, for an item that has no price. */
function checkPriced(resource: SimpleResource, before: Values, item: Values, payments: PaymentInput[]): void {
  const table = paidTable(resource);
  if (table && (addsUnpricedPayment(table, item, payments) || addsUnpricedPlan(table, before, item)))
    throw refuse(422, "priceNeeded");
}

/** Splits a request body into the row's own columns, its payments (undefined: left as they are) and the days of its rates. */
function splitBody(body: Values): { entered: Values; payments?: PaymentInput[] | undefined; rateDays: ChosenDays } {
  const { payments, rate_on, rest_rate_on, ...entered } = body;
  return {
    entered,
    payments: payments as PaymentInput[] | undefined,
    rateDays: { rate_on, rest_rate_on } as ChosenDays,
  };
}

/** Stores new values in a row; one that has none to change stays as it is. */
async function writeValues(trx: AnyDb, resource: SimpleResource, existing: Values, changes: Values): Promise<Values> {
  if (Object.keys(changes).length === 0) return existing;
  return trx
    .updateTable(tableOf(resource))
    .set(changes)
    .where("id", "=", existing.id)
    .returningAll()
    .executeTakeFirstOrThrow();
}

export async function createRecord(resource: SimpleResource, body: Values): Promise<Values> {
  const { entered, payments = [], rateDays } = splitBody(body);
  const table = paidTable(resource);
  checkPriced(resource, {}, entered, payments);
  const db = await anyDb();
  // BNR's rates are asked for before the transaction, which must not wait for another server.
  const rates = await ratesForPayments(typed(db), payments);
  const values = { ...entered, ...rateChanges(await ratesForItem(typed(db), rateDays)) };
  return db.transaction().execute((trx) =>
    audited(typed(trx), { action: "create", entity: resource.table, refs: [] }, async () => {
      const row: Values = await trx
        .insertInto(tableOf(resource))
        .values(values)
        .returningAll()
        .executeTakeFirstOrThrow();
      const id = Number(row.id);
      const added = table ? await replacePayments(typed(trx), { table, id }, payments, rates) : [];
      return {
        result: await shape(typed(trx), resource, row),
        summary: `Added ${resource.describe(row)}`,
        entityId: id,
        created: [{ table: resource.table, id }, ...added],
      };
    }),
  );
}

export async function updateRecord(resource: SimpleResource, id: number, body: Values): Promise<Values> {
  const { entered, payments, rateDays } = splitBody(body);
  const db = await anyDb();
  const rates = await ratesForPayments(typed(db), payments ?? []);
  const chosenRates = await ratesForItem(typed(db), rateDays);
  // The table whose payments are replaced; null when they stay as they are.
  const table = payments ? paidTable(resource) : null;
  return db.transaction().execute(async (trx) => {
    const existing = await findById(trx, resource, id);
    const changes: Values = { ...entered, ...rateChanges(chosenRates, existing) };
    if (Object.keys(changes).length === 0 && !payments) return shape(typed(trx), resource, existing);
    await resource.checkUpdate?.(typed(trx), existing, changes);
    checkPriced(resource, existing, { ...existing, ...changes }, payments ?? []);
    const refs = [{ table: resource.table, id }, ...(table ? await paidRefs(typed(trx), table, id) : [])];
    return audited(typed(trx), { action: "update", entity: resource.table, refs }, async () => {
      const row = await writeValues(trx, resource, existing, changes);
      const created = table ? await replacePayments(typed(trx), { table, id }, payments ?? [], rates) : [];
      return { result: await shape(typed(trx), resource, row), summary: `Edited ${resource.describe(row)}`, created };
    });
  });
}

/** What a delete answers: `files` says how many went with the item, when it had any. */
interface Deleted {
  ok: true;
  files?: number;
}

export async function deleteRecord(resource: SimpleResource, id: number): Promise<Deleted> {
  const db = await anyDb();
  return db.transaction().execute(async (trx) => {
    const existing = await findById(trx, resource, id);
    const table = paidTable(resource);
    const refs = [
      { table: resource.table, id },
      ...(table ? await paidRefs(typed(trx), table, id) : []),
      ...((await resource.changedByDeleting?.(typed(trx), id)) ?? []),
    ];
    return audited(typed(trx), { action: "delete", entity: resource.table, refs }, async () => {
      const files = table ? await detachFiles(typed(trx), table, id) : 0;
      if (table) await replacePayments(typed(trx), { table, id }, [], new Map());
      await trx.deleteFrom(tableOf(resource)).where("id", "=", id).execute();
      const result: Deleted = files ? { ok: true, files } : { ok: true };
      return { result, summary: `Deleted ${resource.describe(existing)}` };
    });
  });
}
