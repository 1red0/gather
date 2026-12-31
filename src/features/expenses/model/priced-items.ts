import type { Decoration, OtherExpense, PaidInRon, PaidRecord, PlannerData } from "@/shared/domain/records";

import {
  attireName,
  decorName,
  entertainmentName,
  otherExpenseName,
  photoVideoName,
  type ItemName,
} from "./item-names";

export const EXPENSE_CATEGORIES = ["Venue", "Attire", "Decor", "Entertainment", "Photo + video", "Other"] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

/** Something bought at a listed price: everything on the budget except the venues. */
export interface PricedItem extends ItemName {
  resource: "attires" | "decorations" | "entertainments" | "photo-videos" | "other-expenses";
  category: ExpenseCategory;
  record: PaidRecord & PaidInRon;
  /** The price as listed; null when not entered. */
  price: number | null;
  /** How many are bought at that price, for what is priced by the piece. */
  quantity?: number;
}

const DECOR_ORDER = [
  "flowers",
  "lighting",
  "candles",
  "textiles",
  "tableware",
  "furniture",
  "backdrop",
  "signage",
  "other",
];
const OTHER_ORDER = ["rings", "invitations", "beauty", "transport", "favors", "documents", "other"];

/** Decor grouped by category, in the list's order. */
const decorInOrder = (items: Decoration[]) =>
  [...items].sort(
    (left, right) =>
      DECOR_ORDER.indexOf(left.decoration_type) - DECOR_ORDER.indexOf(right.decoration_type) || left.id - right.id,
  );

/** Other expenses grouped by category, in the list's order. */
const othersInOrder = (items: OtherExpense[]) =>
  [...items].sort(
    (left, right) => OTHER_ORDER.indexOf(left.category) - OTHER_ORDER.indexOf(right.category) || left.id - right.id,
  );

/** Whether something counts in the budget: an offer is there only to compare. A venue has no such choice. */
export const isBooked = (record: PaidRecord): boolean =>
  !("booking_status" in record) || record.booking_status === "booked";

/** What the item costs; null when it has no price yet. */
export const itemCost = ({ price, quantity = 1 }: PricedItem) => (price == null ? null : price * quantity);

/** Every item with a listed price, in the order the budget shows them. */
export function pricedItems(data: Omit<PlannerData, "guests">): PricedItem[] {
  return [
    ...data.attires.map((record): PricedItem => ({
      ...attireName(record),
      resource: "attires",
      category: "Attire",
      record,
      price: record.price,
    })),
    ...decorInOrder(data.decorations).map((record): PricedItem => ({
      ...decorName(record),
      resource: "decorations",
      category: "Decor",
      record,
      price: record.price,
      quantity: record.quantity ?? 1,
    })),
    ...data.entertainments.map((record): PricedItem => ({
      ...entertainmentName(record),
      resource: "entertainments",
      category: "Entertainment",
      record,
      price: record.price,
    })),
    ...data["photo-videos"].map((record): PricedItem => ({
      ...photoVideoName(record),
      resource: "photo-videos",
      category: "Photo + video",
      record,
      price: record.price,
    })),
    ...othersInOrder(data["other-expenses"]).map((record): PricedItem => ({
      ...otherExpenseName(record),
      resource: "other-expenses",
      category: "Other",
      record,
      price: record.price,
    })),
  ];
}
