/**
 * Whether a page's CSV or PDF would have anything in it. The download buttons
 * are off when it wouldn't. Each answer follows what its file leaves out:
 * src/features/records/server/exports.ts for the CSVs, the `*-pdf.ts` files for the PDFs.
 */
import type { Guest, PlannerData, SeatingTable } from "@/shared/domain/records";
import { statusOf } from "@/features/guests/model/children-report";
import { hasGift } from "@/shared/domain/gifts";
import type { WeddingBudget } from "@/shared/domain/schemas/event";

/** The guest list PDF leaves out whoever declined; the CSV has everyone. */
export const hasGuestsToList = (guests: Guest[]): boolean => guests.some((guest) => statusOf(guest) !== "no");

/** The seating CSV has a row for each guest at a table. */
export function hasSeatedGuests(tables: SeatingTable[], guests: Guest[]): boolean {
  const ids = new Set(tables.map((table) => table.id));
  return guests.some((guest) => guest.table_id !== null && ids.has(guest.table_id) && guest.rsvp_status !== "no");
}

/**
 * The seating PDF shows the tables, empty ones too, and who has no seat yet. One
 * empty table is no plan: every wedding starts with its wedding party table.
 */
export const hasSeatingPlan = (tables: SeatingTable[], guests: Guest[]): boolean =>
  tables.length > 1 || (tables.length === 1 && guests.some((guest) => guest.rsvp_status !== "no"));

/** The budget PDF shows what the wedding costs, priced yet or not, the gifts and the total budget, once set. */
export function hasBudget(data: PlannerData, budget: WeddingBudget | null): boolean {
  // Never set, or taken away again: a budget without an amount.
  if (budget?.amount != null) return true;
  const { guests, venues, attires, entertainments } = data;
  const costs = [venues, attires, data.decorations, entertainments, data["photo-videos"], data["other-expenses"]];
  return costs.some((items) => items.length > 0) || guests.some(hasGift);
}
