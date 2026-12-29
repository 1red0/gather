"use client";

import { usePlannerData } from "@/features/records/hooks/usePlannerData";
import { FALLBACK_RATE } from "@/shared/domain/currency";
import type { PlannerData } from "@/shared/domain/records";
import { t } from "@/shared/i18n";
import { Loading } from "@/shared/ui/Loading";
import { PageTitle } from "@/shared/ui/PageTitle";
import { PanelHeading } from "@/shared/ui/Panel";
import { usePlanner } from "@/shared/ui/PlannerContext";

import { useBudgetFigures } from "../hooks/useBudgetFigures";
import { useWeddingBudget, type LoadedBudget } from "../hooks/useWeddingBudget";
import { buildGiftSummary } from "../model/gift-summary";
import { readyToPrice } from "../model/item-money";
import { compareVenues, type PickedVenues } from "../model/venue-choice";
import { compareWithBudget } from "../model/wedding-budget";
import { CostDetails } from "./CostDetails";
import { CostShares } from "./CostShares";
import { EstimateBasis } from "./EstimateBasis";
import { EstimatedTotal } from "./EstimatedTotal";
import { ExportBudgetButton } from "./ExportBudgetButton";
import { MoneyMetrics } from "./MoneyMetrics";
import { PaymentsTable } from "./PaymentsTable";
import { VenueComparisonPanel } from "./VenueComparison";
import { WeddingBudgetPanel } from "./WeddingBudget";

function BudgetReport({
  data,
  picked,
  onPicked,
  loaded,
}: {
  data: PlannerData;
  picked: PickedVenues;
  onPicked: () => void;
  loaded: LoadedBudget;
}) {
  const { exchangeRate } = usePlanner();
  const { priced, report, payments } = useBudgetFigures(data);
  const rate = exchangeRate?.rate ?? FALLBACK_RATE.rate;
  return (
    <>
      <EstimatedTotal report={report} />
      <WeddingBudgetPanel {...loaded} total={report.total} />
      <VenueComparisonPanel
        comparisons={compareVenues(priced)}
        picked={picked}
        compare={(total) => loaded.budget && compareWithBudget(loaded.budget, total, rate)}
        onPicked={onPicked}
      />
      <MoneyMetrics payments={payments} gifts={buildGiftSummary(data, report)} />
      <PaymentsTable lines={payments.lines} />
      <div className="insight-grid expense-grid">
        <section className="insight-panel">
          <PanelHeading eyebrow={t("BY CATEGORY")} icon="chart" title={t("Cost breakdown")} />
          <div className="expense-breakdown">
            <CostShares categories={report.categories} className="expense-category" />
          </div>
        </section>
        <EstimateBasis />
      </div>
      <CostDetails rows={report.rows} />
    </>
  );
}

export function Expenses() {
  const { data, picked, error, reload } = usePlannerData();
  const { exchangeRate } = usePlanner();
  const loaded = useWeddingBudget();
  const { budget, settled } = loaded;
  const canCompare = settled && (exchangeRate !== null || budget?.currency !== "EUR");
  const ready = data && picked && readyToPrice(data, exchangeRate) && canCompare;
  return (
    <section className="page-content insight-page" aria-labelledby="expenses-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("COSTS, PAYMENTS AND GIFTS")}</p>
          <PageTitle id="expenses-title">{t("Budget")}</PageTitle>
          <p className="page-description">
            {t("Estimated costs from your vendors and guest menus, what is paid, and what is still owed.")}
          </p>
        </div>
        <ExportBudgetButton data={settled ? data : null} budget={budget} />
      </div>
      <div className="insight-content">
        {ready ? (
          <BudgetReport data={data} picked={picked} onPicked={reload} loaded={loaded} />
        ) : (
          <Loading variant="cards" rows={4} error={error} onRetry={reload} />
        )}
      </div>
    </section>
  );
}
