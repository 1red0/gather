/**
 * Who sees what things cost: prices, payments, the budget and the guests'
 * gifts. Guarded here for every route at once (http.ts), so a new answer can't
 * forget it: amounts are taken out of what a member without the permission
 * gets, and refused in what they send.
 */
import type { Kysely } from "kysely";

import { refuse } from "@/shared/errors";

import { currentActor } from "./actor";
import { loadEntry, type HistoryEntry } from "./audit/history";
import type { Snapshot } from "./audit/snapshots";
import type { Database } from "./db/types";

type Fields = Record<string, unknown>;

/** Whether what is asked for is about a wedding whose money this person doesn't see. */
export function hidesMoney(): boolean {
  const { eventId, budget = "none" } = currentActor();
  return eventId !== undefined && budget !== "see";
}

/** Throws 403 unless the signed-in member sees the budget of the open wedding. */
export function requireBudget(): void {
  if (hidesMoney()) throw refuse(403, "noBudgetAccess");
}

const LISTS = new Set(["payments", "fees", "planned_payments"]);
const isAmount = (field: string) =>
  field === "price" || field.startsWith("price_") || field.startsWith("gift_amount") || field === "budget_amount";

/** Fields that only say something about money, besides the amounts. */
const ABOUT_MONEY = new Set([...LISTS, "currency", "rate_on", "rest_rate_on", "drinks_price_mode"]);
const isAboutMoney = (field: string) => isAmount(field) || ABOUT_MONEY.has(field);

const isFields = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value) && !(value instanceof Date);

const isPayment = (value: unknown) => isFields(value) && value.table === "payments";

function withoutAmount(field: string, value: unknown): unknown {
  if (isAmount(field)) return null;
  // The history has a row's lists as text.
  if (LISTS.has(field)) return Array.isArray(value) ? [] : null;
  return withoutMoney(value);
}

/** An answer without its amounts: no prices, payments or gifts, at any depth. */
export function withoutMoney(value: unknown): unknown {
  if (Array.isArray(value)) return value.filter((item) => !isPayment(item)).map(withoutMoney);
  if (!isFields(value)) return value;
  return Object.fromEntries(Object.entries(value).map(([field, inner]) => [field, withoutAmount(field, inner)]));
}

const mentionsMoney = (value: unknown): boolean => {
  if (Array.isArray(value)) return value.some(mentionsMoney);
  return isFields(value) && Object.entries(value).some(([field, inner]) => isAboutMoney(field) || mentionsMoney(inner));
};

/** Throws 403 when someone who doesn't see the amounts sends one. */
export function refuseMoney(body: unknown): void {
  if (hidesMoney() && mentionsMoney(body)) throw refuse(403, "noBudgetAccess");
}

/** What rows of the history say about money, to compare them before and after a change. */
const moneyIn = (snaps: Snapshot[]): string =>
  JSON.stringify(
    snaps
      .toSorted((left, right) => left.table.localeCompare(right.table) || left.id - right.id)
      .map(({ table, id, row }) => [
        `${table}:${id}`,
        Object.entries(row ?? {}).filter(([field]) => table === "payments" || isAmount(field) || isAboutMoney(field)),
      ])
      .filter(([, fields]) => fields?.length),
  );

const changesMoney = ({ action, before, after }: HistoryEntry): boolean =>
  action !== "create" && action !== "delete" && moneyIn(before) !== moneyIn(after);

/**
 * Undoing a change of amounts takes the same permission as making it. What
 * they did themselves can always be taken back: pairing two guests moves a
 * gift that they don't see.
 */
export async function requireBudgetForUndo(db: Kysely<Database>, entryId: number): Promise<void> {
  if (!hidesMoney()) return;
  const made = await db.selectFrom("audit_log").select("user_id").where("id", "=", entryId).executeTakeFirst();
  if (made?.user_id === currentActor().userId) return;
  if (changesMoney(await loadEntry(db, entryId))) throw refuse(403, "noBudgetUndo");
}
