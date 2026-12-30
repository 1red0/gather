"use client";

import { useState } from "react";

import { useBudgetFigures } from "@/features/expenses/hooks/useBudgetFigures";
import { readyToPrice } from "@/features/expenses/model/item-money";
import { usePlannerData } from "@/features/records/hooks/usePlannerData";
import type { PlannerData } from "@/shared/domain/records";
import { t } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";
import { Loading } from "@/shared/ui/Loading";
import { PageTitle } from "@/shared/ui/PageTitle";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { PlannerLink } from "@/shared/ui/PlannerLink";

import { guestTotals } from "../model/guest-totals";
import { upcomingItems } from "../model/upcoming";
import { ChildrenPanel } from "./ChildrenPanel";
import { ComingUp } from "./ComingUp";
import { CostOverview } from "./CostOverview";
import { GuestMetrics } from "./GuestMetrics";
import { PlacesPanel } from "./PlacesPanel";
import { QuickLinks } from "./QuickLinks";
import { RsvpSummary } from "./RsvpSummary";
import { TablePlan } from "./TablePlan";

function DashboardPanels({ data, reload }: { data: PlannerData; reload: () => void }) {
  const { formatMoney, seesBudget } = usePlanner();
  const { guests, tables } = data;
  const { report, estimate, payments } = useBudgetFigures(data);
  const totals = guestTotals(guests, tables);
  return (
    <>
      <GuestMetrics totals={totals} tables={tables} />
      <ComingUp items={upcomingItems(data.tasks, seesBudget ? payments.lines : [], formatMoney)} onPaid={reload} />
      <div className="insight-grid">
        <TablePlan tables={tables} guests={guests} needsTable={totals.needsTable.total} />
        <RsvpSummary totals={totals} teamMenus={report.teamMenus} />
      </div>
      <PlacesPanel guests={guests} />
      <ChildrenPanel guests={guests} tables={tables} />
      {seesBudget && <CostOverview report={report} estimate={estimate} />}
      <QuickLinks />
    </>
  );
}

/** Closed for this visit: nothing about it is kept in the browser. */
let hintClosed = false;

/** For accounts from before there were emails; it goes away once theirs has one. */
function AddEmailHint() {
  const { email } = usePlanner();
  const [closed, setClosed] = useState(hintClosed);
  if (email !== null || closed) return null;
  const close = () => {
    hintClosed = true;
    setClosed(true);
  };
  return (
    <div className="inline-notice is-quiet add-email">
      <p>
        {t(
          "Your account has no email yet. Add it, or link your Google account, so you don't end up with a second account.",
        )}{" "}
        <PlannerLink href="/settings">{t("Open Settings")}</PlannerLink>
      </p>
      <button className="icon-button" type="button" aria-label={t("Dismiss message")} onClick={close}>
        ×
      </button>
    </div>
  );
}

export function Dashboard() {
  const { data, error, reload } = usePlannerData();
  const { exchangeRate } = usePlanner();
  return (
    <section className="page-content insight-page" aria-labelledby="dashboard-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("THE WHOLE DAY, AT A GLANCE")}</p>
          <PageTitle id="dashboard-title">{t("Dashboard")}</PageTitle>
          <p className="page-description">{t("A quick read on your guest list, seating, and estimated costs.")}</p>
        </div>
        <PlannerLink className="button button-primary" href="/seating">
          <NavIcon name="seating" />
          {t("Tables & seating")}
        </PlannerLink>
      </div>
      <AddEmailHint />
      <div className="insight-content">
        {data && readyToPrice(data, exchangeRate) ? (
          <DashboardPanels data={data} reload={reload} />
        ) : (
          <Loading variant="cards" rows={4} error={error} onRetry={reload} />
        )}
      </div>
    </section>
  );
}
