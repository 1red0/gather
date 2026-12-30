"use client";

import { choiceLabel } from "@/features/records/model/choices";
import { t, tn } from "@/shared/i18n";
import { PlaceIcon } from "@/shared/ui/PlaceIcon";
import { rateNote, usePlanner } from "@/shared/ui/PlannerContext";

import { billedGuests } from "../model/billed-guests";
import type { ExpenseReport, VenueCost } from "../model/expense-report";
import { BothTotals } from "./BothTotals";

function VenueInTotal({ venue, type, cost }: VenueCost) {
  const { formatMoney } = usePlanner();
  const shown = cost === null ? t("Not priced") : formatMoney(cost);
  return (
    <li>
      <PlaceIcon kind={type} />
      <span>
        <small>{choiceLabel("venue_type", type)}</small>
        {venue.name}
      </span>
      <strong>{type !== "restaurant" && !venue.fees.length ? t("No fees") : shown}</strong>
    </li>
  );
}

/** Who and what the restaurant's cost was worked out for, in words. */
function CalculationNote({ report }: { report: ExpenseReport }) {
  const { childrenCount, teamMenus } = report;
  return (
    <p className="calculation-note">
      {t("Known costs and money already paid; no unpriced items.")} {billedGuests(report)}
      {childrenCount > 0 &&
        ` ${tn(childrenCount, "{n} child comes with them and is counted at the menu their parents chose (no drinks).", "{n} children come with them and are counted at the menus their parents chose (no drinks).")}`}
      {teamMenus.total > 0 &&
        ` ${tn(teamMenus.total, "The restaurant also serves {n} menu to the vendors' teams (entertainment, photo + video).", "The restaurant also serves {n} menus to the vendors' teams (entertainment, photo + video).")}`}
    </p>
  );
}

/** The budget page's two big numbers, the venues in them, and what they were worked out from. */
export function BudgetTotals({ report, estimate }: { report: ExpenseReport; estimate: ExpenseReport }) {
  const { exchangeRate } = usePlanner();
  return (
    <>
      <div className="expense-total-panel">
        <div className="expense-total-copy">
          <BothTotals report={report} estimate={estimate} />
        </div>
        <div className="venue-included">
          <span>{t("Venues in the budget so far")}</span>
          {report.venues.length ? (
            <ul>
              {report.venues.map((venue) => (
                <VenueInTotal key={venue.venue.id} {...venue} />
              ))}
            </ul>
          ) : (
            <p>{t("No venues yet.")}</p>
          )}
        </div>
      </div>
      <CalculationNote report={report} />
      <p
        className={`exchange-rate-status${exchangeRate?.source === "Fallback" ? " is-fallback" : ""}`}
        aria-live="polite"
      >
        {exchangeRate && rateNote(exchangeRate)}
      </p>
    </>
  );
}
