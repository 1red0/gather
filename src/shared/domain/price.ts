import type { PaidTable } from "./enums";

/** Most payments one item can list. */
export const MAX_PAYMENTS = 60;

/** Said when a payment is added to something that costs nothing yet. */
export const PRICE_NEEDED = "Enter the price first: payments can't be added while it is 0";

const MENU_AND_DRINKS_PRICES = [
  "price_menu_standard",
  "price_menu_vegetarian",
  "price_menu_child",
  "price_menu_child_vegetarian",
  "price_menu_vendor",
  "price_drinks",
];

/** A venue's fees, as a list or as the JSON its column holds. */
function feeAmounts(fees: unknown): unknown[] {
  const list: unknown = typeof fees === "string" && fees ? JSON.parse(fees) : fees;
  return Array.isArray(list) ? list.map((fee: { amount?: unknown }) => fee.amount) : [];
}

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

/** Whether a list of payments adds one to an item without a price. Those already saved can still be corrected or removed. */
export const addsUnpricedPayment = (
  table: PaidTable,
  item: Record<string, unknown>,
  payments: ReadonlyArray<{ id?: unknown }>,
) => payments.some((payment) => payment.id == null) && !hasPrice(table, item);
