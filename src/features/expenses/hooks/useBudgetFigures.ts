"use client";

import type { PlannerData } from "@/shared/domain/records";
import { FALLBACK_RATE } from "@/shared/domain/currency";
import { usePlanner } from "@/shared/ui/PlannerContext";

import { buildExpenseReport } from "../model/expense-report";
import { dataInRon } from "../model/item-money";
import { buildPaymentReport } from "../model/payment-report";

/** What the wedding costs and what is paid, in the chosen currency's money. */
export function useBudgetFigures(data: PlannerData) {
  const { currency, exchangeRate, formatMoney } = usePlanner();
  const priced = dataInRon(data, exchangeRate?.rate ?? FALLBACK_RATE.rate, currency);
  const report = buildExpenseReport(priced, formatMoney);
  return { priced, report, payments: buildPaymentReport(priced, report) };
}
