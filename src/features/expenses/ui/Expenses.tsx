"use client";

import type { ReactNode } from "react";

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
import type { PickedVenues } from "../model/venue-choice";
import { compareWithBudget } from "../model/wedding-budget";
import { BudgetTotals } from "./BudgetTotals";
import { CostDetails } from "./CostDetails";
import { CostShares } from "./CostShares";
import { EstimateBasis } from "./EstimateBasis";
import { ExportBudgetButton } from "./ExportBudgetButton";
import { GiftsButton } from "./GiftsDialog";
import { GiftMetrics, PaymentMetrics } from "./MoneyMetrics";
import { PaymentsTable } from "./PaymentsTable";
import { VenueComparisonPanel } from "./VenueComparison";
import { WeddingBudgetPanel } from "./WeddingBudget";

function BudgetReport({
  data,
  picked,
  onChanged,
  loaded,
}: {
  data: PlannerData;
  picked: PickedVenues;
  onChanged: () => void;
  loaded: LoadedBudget;
}) {
  const { exchangeRate } = usePlanner();
  const { priced, report, estimate, payments } = useBudgetFigures(data);
  const rate = exchangeRate?.rate ?? FALLBACK_RATE.rate;
  return (
    <>
      <PaymentMetrics payments={payments} />
      <BudgetTotals report={report} estimate={estimate} />
      <PaymentsTable lines={payments.lines} data={data} onPaid={onChanged} />
      <WeddingBudgetPanel {...loaded} soFar={report.total} estimate={estimate.total} />
      <VenueComparisonPanel
        data={priced}
        expected={estimate.guestCount}
        picked={picked}
        compare={(total) => loaded.budget && compareWithBudget(loaded.budget, total, rate)}
        onPicked={onChanged}
      />
      <GiftMetrics gifts={buildGiftSummary(priced, report)} />
      <div className="insight-grid expense-grid">
        <section className="insight-panel">
          <PanelHeading eyebrow={t("BY CATEGORY")} icon="chart" title={t("Cost breakdown")} />
          <div className="expense-breakdown">
            <CostShares categories={report.categories} className="expense-category" />
          </div>
        </section>
        <EstimateBasis report={report} />
      </div>
      <CostDetails rows={report.rows} />
    </>
  );
}

const BudgetHeading = ({ children }: { children?: ReactNode }) => (
  <div className="page-heading">
    <div>
      <p className="eyebrow">{t("COSTS, PAYMENTS AND GIFTS")}</p>
      <PageTitle id="expenses-title">{t("Budget")}</PageTitle>
      <p className="page-description">
        {t("Estimated costs from your vendors and guest menus, what is paid, and what is still owed.")}
      </p>
    </div>
    {children}
  </div>
);

/** The page for someone who isn't given the permission, such as from a link that was sent to them. */
const NotShown = () => (
  <div className="empty-state list-frame">
    <h2>{t("You don't see the budget")}</h2>
    <p>{t("An admin of the wedding can show it to you, on the Members page.")}</p>
  </div>
);

/** What the page holds, once everything it needs is there. */
function BudgetContent() {
  const { data, picked, error, reload } = usePlannerData();
  const { exchangeRate } = usePlanner();
  const loaded = useWeddingBudget();
  const { budget, settled } = loaded;
  const canCompare = settled && (exchangeRate !== null || budget?.currency !== "EUR");
  const ready = data && picked && readyToPrice(data, exchangeRate) && canCompare;
  return (
    <>
      <BudgetHeading>
        <div className="heading-actions no-print">
          <ExportBudgetButton data={settled ? data : null} budget={budget} />
          <GiftsButton data={data} onSaved={reload} />
        </div>
      </BudgetHeading>
      <div className="insight-content">
        {ready ? (
          <BudgetReport data={data} picked={picked} onChanged={reload} loaded={loaded} />
        ) : (
          <Loading variant="cards" rows={4} error={error} onRetry={reload} />
        )}
      </div>
    </>
  );
}

export function Expenses() {
  const { seesBudget } = usePlanner();
  return (
    <section className="page-content insight-page" aria-labelledby="expenses-title">
      {seesBudget ? (
        <BudgetContent />
      ) : (
        <>
          <BudgetHeading />
          <NotShown />
        </>
      )}
    </section>
  );
}
