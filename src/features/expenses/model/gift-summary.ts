import type { PlannerData } from "@/shared/domain/records";

import type { ExpenseReport } from "./expense-report";

export interface GiftSummary {
  total: number;
  /** Guests with a gift recorded. */
  givers: number;
  /** Total gifts minus the estimated total cost. */
  balance: number;
  /** Estimated total cost per person coming, children included. */
  costPerGuest: number | null;
}

/** What the guests gave, from data whose gifts are in RON (see dataInRon). */
export function buildGiftSummary(data: PlannerData, report: ExpenseReport): GiftSummary {
  const gifts = data.guests.map((guest) => guest.gift_amount ?? 0).filter((amount) => amount > 0);
  const total = gifts.reduce((sum, amount) => sum + amount, 0);
  return {
    total,
    givers: gifts.length,
    balance: total - report.total,
    costPerGuest: report.guestCount ? report.total / report.guestCount : null,
  };
}
