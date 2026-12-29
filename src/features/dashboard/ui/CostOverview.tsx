"use client";

import type { ExpenseReport } from "@/features/expenses/model/expense-report";
import { BudgetLine } from "@/features/expenses/ui/BudgetLine";
import { CostShares } from "@/features/expenses/ui/CostShares";
import { t } from "@/shared/i18n";
import { PanelHeading } from "@/shared/ui/Panel";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { PlannerLink } from "@/shared/ui/PlannerLink";

/** The estimated costs in short, with the way to the whole budget. */
export function CostOverview({ report }: { report: ExpenseReport }) {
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
          <strong>{formatMoney(report.total)}</strong>
          <span>{t("Known costs, including the venues")}</span>
          <BudgetLine total={report.total} />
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
