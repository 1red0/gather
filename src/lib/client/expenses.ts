import type { ApiRecord } from "./api";
import { humanize } from "./format";
import type { ResourceKey } from "./resources";

export type PlannerData = Record<ResourceKey, ApiRecord[]>;

export interface ExpenseRow {
  category: string;
  item: string;
  basis: string;
  amount: number | null;
}

export interface ExpenseReport {
  rows: ExpenseRow[];
  categories: Array<{ name: string; amount: number }>;
  total: number;
  selectedVenue: ApiRecord | undefined;
}

export const EXPENSE_CATEGORIES = ["Venue", "Attire", "Decor", "Entertainment", "Photo + video"] as const;

/**
 * Estimates the wedding's known costs. Item prices are taken as listed
 * (decor multiplies by quantity); the selected venue adds menus and drinks
 * for every guest who replied yes. Venues are alternatives, so only one is
 * ever included.
 */
export function buildExpenseReport(
  data: PlannerData,
  venueId: string,
  formatMoney: (value: number) => string,
): ExpenseReport {
  const rows: ExpenseRow[] = [];
  const add = (category: string, item: string, basis: string, amount: number | null) =>
    rows.push({ category, item, basis, amount });
  const listed = (price: unknown) => (price == null ? "Price not entered" : "Listed price");
  const amount = (price: unknown) => (price == null ? null : Number(price));

  for (const item of data.attires) {
    add("Attire", item.description || `${humanize(item.attire_type)} attire`, listed(item.price), amount(item.price));
  }
  for (const item of data.decorations) {
    const quantity = item.quantity ?? 1;
    add(
      "Decor",
      item.name,
      item.price == null ? "Price not entered" : `${quantity} × ${formatMoney(Number(item.price))} each`,
      item.price == null ? null : Number(item.price) * quantity,
    );
  }
  for (const item of data.entertainments) {
    add("Entertainment", item.description || humanize(item.type), listed(item.price), amount(item.price));
  }
  for (const item of data["photo-videos"]) {
    add("Photo + video", item.description || humanize(item.type), listed(item.price), amount(item.price));
  }

  const selectedVenue = data.venues.find((venue) => String(venue.id) === String(venueId));
  if (selectedVenue) {
    const confirmed = data.guests.filter((guest) => guest.rsvp_status === "yes");
    const guestsLabel = (count: number) => `${count} ${count === 1 ? "guest" : "guests"}`;
    const menus: Array<[string, number, unknown]> = [
      ["Standard menus", confirmed.filter((guest) => guest.menu_type === "standard").length, selectedVenue.price_menu_standard],
      ["Vegetarian menus", confirmed.filter((guest) => guest.menu_type === "vegetarian").length, selectedVenue.price_menu_vegetarian],
    ];
    for (const [label, count, rate] of menus) {
      add(
        "Venue",
        `${selectedVenue.name}: ${label}`,
        rate == null ? "Rate not entered" : `${guestsLabel(count)} × ${formatMoney(Number(rate))} each`,
        rate == null ? null : count * Number(rate),
      );
    }
    const drinksRate = selectedVenue.price_drinks;
    const estimated = selectedVenue.drinks_price_mode === "average_per_person";
    add(
      "Venue",
      `${selectedVenue.name}: Drinks`,
      drinksRate == null
        ? "Rate not entered"
        : `${estimated ? "Estimated average" : "Fixed open bar"}: ${guestsLabel(confirmed.length)} × ${formatMoney(Number(drinksRate))} each`,
      drinksRate == null ? null : confirmed.length * Number(drinksRate),
    );
  }

  const categories = EXPENSE_CATEGORIES.map((name) => ({
    name,
    amount: rows.filter((row) => row.category === name).reduce((sum, row) => sum + (row.amount ?? 0), 0),
  }));
  const total = rows.reduce((sum, row) => sum + (row.amount ?? 0), 0);
  return { rows, categories, total, selectedVenue };
}
