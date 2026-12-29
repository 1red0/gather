import type { DB } from "@/server/db";
import type { WeddingBudget } from "@/shared/domain/schemas/event";

import { changeRow, type Executor, findRow } from "./event-row";

/** The most the couple wants to spend in all; without a budget the amount is null. */
export async function getWeddingBudget(db: Executor): Promise<WeddingBudget> {
  const row = await findRow(db);
  return { amount: row?.budget_amount ?? null, currency: row?.budget_currency ?? "RON" };
}

export async function saveWeddingBudget(
  db: DB,
  { amount, currency }: WeddingBudget,
): Promise<WeddingBudget & { change_id: number | null }> {
  const values = { budget_amount: amount, budget_currency: amount === null ? null : currency };
  const summary = amount === null ? "Removed the wedding budget" : `Set the wedding budget to ${amount} ${currency}`;
  const change_id = await db.transaction().execute((trx) => changeRow(trx, values, summary));
  return { amount, currency, change_id };
}
