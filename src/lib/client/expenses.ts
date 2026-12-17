import type { ApiRecord } from "./api";
import { t, tn } from "@/lib/i18n";

import { choiceLabel } from "./resources";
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

const photoVideoLabel = (type: string) => choiceLabel("photo_video_type", type);
const attireLabel = (item: ApiRecord) => item.description || t("{who} attire", { who: choiceLabel("attire_type", item.attire_type) });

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
  const listed = (price: unknown) => (price == null ? t("Price not entered") : t("Listed price"));
  const amount = (price: unknown) => (price == null ? null : Number(price));

  for (const item of data.attires) {
    add("Attire", attireLabel(item), listed(item.price), amount(item.price));
  }
  for (const item of data.decorations) {
    const quantity = item.quantity ?? 1;
    add(
      "Decor",
      item.name,
      item.price == null ? t("Price not entered") : t("{n} × {price} each", { n: quantity, price: formatMoney(Number(item.price)) }),
      item.price == null ? null : Number(item.price) * quantity,
    );
  }
  for (const item of data.entertainments) {
    add("Entertainment", item.description || choiceLabel("entertainment_type", item.type), listed(item.price), amount(item.price));
  }
  for (const item of data["photo-videos"]) {
    add("Photo + video", item.description || photoVideoLabel(item.type), listed(item.price), amount(item.price));
  }

  const selectedVenue = data.venues.find((venue) => String(venue.id) === String(venueId));
  if (selectedVenue) {
    const confirmed = data.guests.filter((guest) => guest.rsvp_status === "yes");
    const guestsLabel = (count: number) => tn(count, "{n} guest", "{n} guests");
    const menus: Array<[string, number, unknown]> = [
      [t("Standard menus"), confirmed.filter((guest) => guest.menu_type === "standard").length, selectedVenue.price_menu_standard],
      [t("Vegetarian menus"), confirmed.filter((guest) => guest.menu_type === "vegetarian").length, selectedVenue.price_menu_vegetarian],
    ];
    for (const [label, count, rate] of menus) {
      add(
        "Venue",
        `${selectedVenue.name}: ${label}`,
        rate == null ? t("Rate not entered") : t("{n} × {price} each", { n: guestsLabel(count), price: formatMoney(Number(rate)) }),
        rate == null ? null : count * Number(rate),
      );
    }
    const drinksRate = selectedVenue.price_drinks;
    const estimated = selectedVenue.drinks_price_mode === "average_per_person";
    add(
      "Venue",
      `${selectedVenue.name}: ${t("Drinks")}`,
      drinksRate == null
        ? t("Rate not entered")
        : `${estimated ? t("Estimated average") : t("Fixed open bar")}: ${t("{n} × {price} each", { n: guestsLabel(confirmed.length), price: formatMoney(Number(drinksRate)) })}`,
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

// ---------------------------------------------------------------------------
// Payments and gifts
// ---------------------------------------------------------------------------

export interface PaymentLine {
  resource: string;
  id: number;
  category: string;
  item: string;
  /** Estimated cost, or null when not priced. */
  cost: number | null;
  paid: number;
  /** cost - paid, never negative; null when not priced. */
  remaining: number | null;
  due_date: string | null;
}

export interface PaymentReport {
  lines: PaymentLine[];
  totalPaid: number;
  totalRemaining: number;
}

/**
 * What each vendor costs, what has been paid and what is still owed. Only
 * the selected venue counts; its cost is the venue estimate (menus, drinks).
 */
export function buildPaymentReport(data: PlannerData, report: ExpenseReport): PaymentReport {
  const lines: PaymentLine[] = [];
  const add = (resource: string, record: ApiRecord, category: string, item: string, cost: number | null) => {
    const paid = Number(record.amount_paid ?? 0);
    lines.push({
      resource,
      id: record.id,
      category,
      item,
      cost,
      paid,
      remaining: cost == null ? null : Math.max(0, cost - paid),
      due_date: record.due_date ?? null,
    });
  };
  const price = (value: unknown) => (value == null ? null : Number(value));

  if (report.selectedVenue) {
    const venueRows = report.rows.filter((row) => row.category === "Venue");
    const priced = venueRows.some((row) => row.amount != null);
    const cost = priced ? venueRows.reduce((sum, row) => sum + (row.amount ?? 0), 0) : null;
    add("venues", report.selectedVenue, "Venue", report.selectedVenue.name, cost);
  }
  for (const item of data.attires) add("attires", item, "Attire", attireLabel(item), price(item.price));
  for (const item of data.decorations) {
    add("decorations", item, "Decor", item.name, item.price == null ? null : Number(item.price) * (item.quantity ?? 1));
  }
  for (const item of data.entertainments) add("entertainments", item, "Entertainment", item.description || choiceLabel("entertainment_type", item.type), price(item.price));
  for (const item of data["photo-videos"]) add("photo-videos", item, "Photo + video", item.description || photoVideoLabel(item.type), price(item.price));

  // Open payments by due date first, then the rest.
  const sortKey = (line: PaymentLine) => (line.remaining === 0 ? "2" : line.due_date ? `0${line.due_date}` : "1");
  lines.sort((left, right) => sortKey(left).localeCompare(sortKey(right)));
  return {
    lines,
    totalPaid: lines.reduce((sum, line) => sum + line.paid, 0),
    totalRemaining: lines.reduce((sum, line) => sum + (line.remaining ?? 0), 0),
  };
}

export interface GiftSummary {
  total: number;
  /** Guests with a gift recorded. */
  givers: number;
  /** Total gifts minus the estimated total cost. */
  balance: number;
  /** Estimated total cost per confirmed guest. */
  costPerGuest: number | null;
}

export function buildGiftSummary(data: PlannerData, report: ExpenseReport): GiftSummary {
  const withGift = data.guests.filter((guest) => guest.gift_amount != null && Number(guest.gift_amount) > 0);
  const total = withGift.reduce((sum, guest) => sum + Number(guest.gift_amount), 0);
  const confirmed = data.guests.filter((guest) => guest.rsvp_status === "yes").length;
  return {
    total,
    givers: withGift.length,
    balance: total - report.total,
    costPerGuest: confirmed ? report.total / confirmed : null,
  };
}
