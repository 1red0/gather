"use client";

import { useState } from "react";

import { calendarItems, kindsFor } from "@/features/calendar/model/calendar";
import { CalendarEditor } from "@/features/calendar/ui/CalendarEditor";
import { useBudgetFigures } from "@/features/expenses/hooks/useBudgetFigures";
import { readyToPrice } from "@/features/expenses/model/item-money";
import { countedRestaurant } from "@/features/expenses/model/venues";
import { usePlannerData } from "@/features/records/hooks/usePlannerData";
import { CapacityWarning } from "@/features/seating/ui/CapacityWarning";
import type { WeddingDates } from "@/shared/client/event-details";
import { FALLBACK_RATE } from "@/shared/domain/currency";
import { isCoupleType } from "@/shared/domain/enums";
import type { PlannerData } from "@/shared/domain/records";
import { useToday } from "@/shared/hooks/useToday";
import { t } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";
import { Loading } from "@/shared/ui/Loading";
import { PageTitle } from "@/shared/ui/PageTitle";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { PlannerLink } from "@/shared/ui/PlannerLink";

import { guestTotals } from "../model/guest-totals";
import { upcomingItems } from "../model/upcoming";
import { AtAGlance } from "./AtAGlance";
import { ChildrenPanel } from "./ChildrenPanel";
import { ComingUp } from "./ComingUp";
import { CostOverview } from "./CostOverview";
import { FirstSteps } from "./FirstSteps";
import { GuestMetrics } from "./GuestMetrics";
import { NewAnswers } from "./NewAnswers";
import { PlacesPanel } from "./PlacesPanel";
import { QuickLinks } from "./QuickLinks";
import { RsvpSummary } from "./RsvpSummary";
import { TablePlan } from "./TablePlan";
import { WeddingHeader } from "./WeddingHeader";

/** Whether there is anything to pay for. */
const hasCosts = ({ venues, attires, decorations, entertainments, ...data }: PlannerData) =>
  [venues, attires, decorations, entertainments, data["photo-videos"], data["other-expenses"]].some(
    (list) => list.length > 0,
  );

function DashboardPanels({ data, event, reload }: { data: PlannerData; event: WeddingDates; reload: () => void }) {
  const { currency, exchangeRate, formatMoney, seesBudget } = usePlanner();
  const today = useToday();
  const restaurant = countedRestaurant(data);
  const { guests, tables } = data;
  const { report, estimate, payments } = useBudgetFigures(data);
  const totals = guestTotals(guests, tables);
  // A new wedding has nothing to count yet: a wall of zeros says nothing.
  const hasGuests = guests.length > 0;
  const rate = exchangeRate?.rate ?? FALLBACK_RATE.rate;
  const kinds = kindsFor(seesBudget);
  const dated = calendarItems(data, payments, event, { currency, rate, format: formatMoney });
  const upcoming = upcomingItems(
    dated.filter(({ kind }) => kinds.includes(kind)),
    data,
    today,
  );
  return (
    <>
      <WeddingHeader event={event} guests={guests} upcoming={upcoming} />
      <AtAGlance data={data} event={event} totals={totals} leftToPay={payments.totalRemaining} />
      <FirstSteps />
      <NewAnswers guests={guests} today={today} />
      {hasGuests && <GuestMetrics totals={totals} tables={tables} />}
      {restaurant && <CapacityWarning venue={restaurant} guests={guests} withLink />}
      <ComingUp upcoming={upcoming} data={data} today={today} reload={reload} />
      {hasGuests && (
        <div className="insight-grid">
          <TablePlan tables={tables} guests={guests} needsTable={totals.needsTable.total} />
          <RsvpSummary totals={totals} teamMenus={report.teamMenus} />
        </div>
      )}
      {hasGuests && <PlacesPanel guests={guests} />}
      {hasGuests && <ChildrenPanel guests={guests} tables={tables} />}
      {seesBudget && hasCosts(data) && <CostOverview report={report} estimate={estimate} />}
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

/** What most needs doing: guests first, then where they sit. */
function MainAction({ data, reload }: { data: PlannerData; reload: () => void }) {
  const { canEdit } = usePlanner();
  const [adding, setAdding] = useState(false);
  if (!canEdit || data.guests.some(({ guest_type }) => !isCoupleType(guest_type)))
    return (
      <PlannerLink className="button button-primary" href="/seating">
        <NavIcon name="seating" />
        {t("Tables & seating")}
      </PlannerLink>
    );
  return (
    <>
      <button className="button button-primary" type="button" onClick={() => setAdding(true)}>
        <span aria-hidden="true">+</span> {t("Add guest")}
      </button>
      {adding && (
        <CalendarEditor
          editing={{ key: "guests", record: null }}
          data={data}
          day=""
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            reload();
          }}
        />
      )}
    </>
  );
}

export function Dashboard() {
  const { data, event, error, reload } = usePlannerData();
  const { exchangeRate } = usePlanner();
  return (
    <section className="page-content insight-page" aria-labelledby="dashboard-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("THE WHOLE DAY, AT A GLANCE")}</p>
          <PageTitle id="dashboard-title">{t("Dashboard")}</PageTitle>
          <p className="page-description">{t("A quick read on your guest list, seating, and estimated costs.")}</p>
        </div>
        {data && <MainAction data={data} reload={reload} />}
      </div>
      <AddEmailHint />
      <div className="insight-content">
        {data && event && readyToPrice(data, exchangeRate) ? (
          <DashboardPanels data={data} event={event} reload={reload} />
        ) : (
          <Loading variant="cards" rows={4} error={error} onRetry={reload} />
        )}
      </div>
    </section>
  );
}
