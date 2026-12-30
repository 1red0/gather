"use client";

import type { ExpenseReport } from "@/features/expenses/model/expense-report";
import { estimateText, soFarText } from "@/features/expenses/model/guests-counted";
import { BudgetLine } from "@/features/expenses/ui/BudgetLine";
import { CostShares } from "@/features/expenses/ui/CostShares";
import { t } from "@/shared/i18n";
import { PanelHeading } from "@/shared/ui/Panel";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { PlannerLink } from "@/shared/ui/PlannerLink";

/** What the wedding costs so far and is estimated to cost, with the way to the whole budget. */
export function CostOverview({ report, estimate }: { report: ExpenseReport; estimate: ExpenseReport }) {
  const { formatMoney } = usePlanner();
  return (
    <section className="insight-panel cost-overview">
      <PanelHeading
        eyebrow={t("ONE VENUE OF EACH TYPE")}
        icon="expenses"
        title={t("Estimated expenses")}
        aside={<PlannerLink href="/expenses">{t("Open report")}</PlannerLink>}
      />
      <div className="cost-overview-grid">
        <div className="cost-total">
          <p className="eyebrow">{t("BUDGET SO FAR")}</p>
          <strong>{formatMoney(report.total)}</strong>
          <span>{soFarText(report)}</span>
          <p className="eyebrow">{t("ESTIMATED VALUE")}</p>
          <strong className="cost-estimate">{formatMoney(estimate.total)}</strong>
          <span>{estimateText(estimate, report)}</span>
          <BudgetLine total={estimate.total} />
          <small>
            {report.venues.length
              ? t("Includes {venues}.", { venues: report.venues.map(({ venue }) => venue.name).join(", ") })
              : t("No venues yet; venue costs are excluded.")}
          </small>
        </div>
        <div className="cost-list">
          <CostShares categories={report.categories} className="cost-row" />
        </div>
      </div>
    </section>
  );
}
