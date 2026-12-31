"use client";

import { hasBudget } from "@/features/records/model/downloads";
import type { Currency } from "@/shared/domain/currency";
import type { PlannerData } from "@/shared/domain/records";
import type { WeddingBudget } from "@/shared/domain/schemas/event";
import { t } from "@/shared/i18n";
import { MoreActions } from "@/shared/ui/MoreActions";
import { MakePdfButton, type MakePdf } from "@/shared/ui/PdfButton";
import { rateNote, usePlanner } from "@/shared/ui/PlannerContext";

import { buildExpenseReport } from "../model/expense-report";
import { buildGiftSummary } from "../model/gift-summary";
import { ifEveryoneComes } from "../model/guests-counted";
import { dataInRon } from "../model/item-money";
import { buildPaymentReport } from "../model/payment-report";
import { compareVenues } from "../model/venue-choice";
import { compareWithBudget } from "../model/wedding-budget";

/** Downloads the budget as it is shown (venue, currency, language) as a PDF. */
export function ExportBudgetButton({ data, budget }: { data: PlannerData | null; budget: WeddingBudget | null }) {
  const { currency, exchangeRate, formatMoney } = usePlanner();

  const make: MakePdf = async (about) => {
    if (!data || !exchangeRate) return;
    // Loaded on demand: the PDF library is only needed for this button.
    const { downloadExpensesPdf } = await import("../pdf/expenses-pdf");
    const figuresIn = (shown: Currency) => {
      const priced = dataInRon(data, exchangeRate.rate, shown);
      const report = buildExpenseReport(priced, formatMoney);
      const estimate = buildExpenseReport(ifEveryoneComes(priced), formatMoney);
      return {
        report,
        estimate,
        payments: buildPaymentReport(priced, report),
        gifts: buildGiftSummary(priced, report),
        venues: compareVenues(priced),
        budget: budget && compareWithBudget(budget, estimate.total, exchangeRate.rate),
      };
    };
    await downloadExpensesPdf({
      ...about,
      ...figuresIn(currency),
      inOther: figuresIn(currency === "RON" ? "EUR" : "RON"),
      currency,
      ronPerEur: exchangeRate.rate,
      rateNote: rateNote(exchangeRate),
    });
  };

  return (
    <MoreActions label={t("More for the budget")}>
      <MakePdfButton hasData={data && hasBudget(data, budget)} ready={exchangeRate !== null} make={make} />
    </MoreActions>
  );
}
