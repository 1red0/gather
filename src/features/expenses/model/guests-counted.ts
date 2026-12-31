/**
 * Whom the budget counts. "Budget so far" is for the guests who said yes; the
 * estimate also counts everyone who may still come, so that it doesn't look
 * small only because the answers aren't in yet.
 */
import type { PlannerData } from "@/shared/domain/records";
import { t, tn } from "@/shared/i18n";

import type { BudgetData, ExpenseReport } from "./expense-report";

type Counted = Pick<ExpenseReport, "guestCount">;

/** The same wedding if everyone who hasn't answered came too, with their children and menus. */
export const ifEveryoneComes = (data: PlannerData): PlannerData => ({
  ...data,
  guests: data.guests.map((guest) =>
    guest.rsvp_status === "pending" ? { ...guest, rsvp_status: "yes" as const } : guest,
  ),
});

/** The same wedding with this many guests, each with a standard menu, whoever is on the list. */
export const ifSoManyCome = (data: PlannerData, count: number): BudgetData => ({
  ...data,
  guests: Array.from({ length: count }, () => ({
    rsvp_status: "yes" as const,
    menu_type: "standard" as const,
    children_count: 0,
    children_menus: [],
  })),
});

/** "For the 40 guests who said yes", children included. */
export const soFarText = ({ guestCount }: Counted): string =>
  guestCount === 0
    ? t("No guest has said yes yet")
    : tn(guestCount, "For the {n} guest who said yes", "For the {n} guests who said yes");

/** "For 90 guests: 40 said yes and 50 haven't answered". */
export function estimateText(estimate: Counted, soFar: Counted): string {
  const waiting = estimate.guestCount - soFar.guestCount;
  if (waiting === 0) return t("The same, because everyone has answered");
  return tn(
    estimate.guestCount,
    "For {n} guest: {yes} said yes, {waiting} not answered yet",
    "For {n} guests: {yes} said yes, {waiting} not answered yet",
    { yes: soFar.guestCount, waiting },
  );
}

/** Beside an amount that grows as more guests say yes: "for the 40 guests confirmed so far". */
export const confirmedText = (count: number): string =>
  count === 0
    ? t("no guest confirmed yet")
    : tn(count, "for the {n} guest confirmed so far", "for the {n} guests confirmed so far");
