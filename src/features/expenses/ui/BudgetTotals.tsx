"use client";

import { choiceLabel } from "@/features/records/model/choices";
import { t } from "@/shared/i18n";
import { PlaceIcon } from "@/shared/ui/PlaceIcon";
import { rateNote, usePlanner } from "@/shared/ui/PlannerContext";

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

/** The budget page's two big numbers, the venues in them, and the exchange rate. */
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
      <p
        className={`exchange-rate-status${exchangeRate?.source === "Fallback" ? " is-fallback" : ""}`}
        aria-live="polite"
      >
        {exchangeRate && rateNote(exchangeRate)}
      </p>
    </>
  );
}
