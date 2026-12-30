import type { PaidTable } from "./enums";

/** The most an amount can be, in RON or EUR: past it, a finger slipped on the zero. */
export const MAX_AMOUNT = 10_000_000;

/** Most payments one item can list. */
export const MAX_PAYMENTS = 60;

/** Most instalments one item can have planned. */
export const MAX_PLANNED_PAYMENTS = 24;

const MENU_AND_DRINKS_PRICES = [
  "price_menu_standard",
  "price_menu_vegetarian",
  "price_menu_child",
  "price_menu_child_vegetarian",
  "price_menu_vendor",
  "price_drinks",
];

/** Fees or planned payments, as a list or as the JSON their column holds. */
function listOf(value: unknown): Array<{ amount?: unknown }> {
  const list: unknown = typeof value === "string" && value ? JSON.parse(value) : value;
  return Array.isArray(list) ? (list as Array<{ amount?: unknown }>) : [];
}

const feeAmounts = (fees: unknown): unknown[] => listOf(fees).map((fee) => fee.amount);

/**
 * Whether an item has a price above 0, so payments can be added to it. A
 * restaurant has one as soon as a menu or the drinks do: its deposit is paid
 * before anyone has replied. A church or City Hall costs its fees.
 */
export function hasPrice(table: PaidTable, item: Record<string, unknown>): boolean {
  const above0 = (value: unknown) => Number(value ?? 0) > 0;
  if (table !== "venues")
    return (
      above0(item.price) &&
      (table !== "decorations" || item.quantity == null || item.quantity === "" || above0(item.quantity))
    );
  if (item.venue_type === "church" || item.venue_type === "city_hall") return feeAmounts(item.fees).some(above0);
  return (
    MENU_AND_DRINKS_PRICES.some((name) => above0(item[name])) ||
    (item.drinks_price_mode === "average_per_person" && above0(item.price_drinks_total))
  );
}

/** What the whole item costs as it is filled in; null when that depends on the guests, or there is no price. */
export function wholePrice(table: PaidTable, item: Record<string, unknown>): number | null {
  if (!hasPrice(table, item)) return null;
  if (table === "venues") {
    if (item.venue_type !== "church" && item.venue_type !== "city_hall") return null;
    return feeAmounts(item.fees).reduce((sum: number, fee) => sum + (Number(fee) || 0), 0);
  }
  return Number(item.price) * (table === "decorations" ? Number(item.quantity || 1) : 1);
}

/** Whether a list of payments adds one to an item without a price. Those already saved can still be corrected or removed. */
export const addsUnpricedPayment = (
  table: PaidTable,
  item: Record<string, unknown>,
  payments: ReadonlyArray<{ id?: unknown }>,
) => payments.some((payment) => payment.id == null) && !hasPrice(table, item);

/** The same for a payment that is only planned. */
export const addsUnpricedPlan = (table: PaidTable, before: Record<string, unknown>, after: Record<string, unknown>) =>
  listOf(after.planned_payments).length > listOf(before.planned_payments).length && !hasPrice(table, after);
