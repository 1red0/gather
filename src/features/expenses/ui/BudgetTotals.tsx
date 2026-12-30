"use client";

import { choiceLabel } from "@/features/records/model/choices";
import { describePeople } from "@/features/seating/model/seating";
import { t, tn } from "@/shared/i18n";
import { PlaceIcon } from "@/shared/ui/PlaceIcon";
import { rateNote, usePlanner } from "@/shared/ui/PlannerContext";

import { estimateText, soFarText } from "../model/guests-counted";
import type { ExpenseReport, VenueCost } from "../model/expense-report";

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
  const { confirmedCount, childrenCount, guestCount, teamMenus } = report;
  const people = describePeople({ adults: confirmedCount, children: childrenCount, total: guestCount });
  return (
    <p className="calculation-note">
      {t("Known costs and money already paid; no unpriced items.")}{" "}
      {t(
        "One venue of each type is added: the restaurant charges menus and drinks for the {n} guests who replied yes ({people}); the church and City Hall add their fees.",
        { n: guestCount, people },
      )}
      {childrenCount > 0 &&
        ` ${tn(childrenCount, "{n} child comes with them and is counted at the menu their parents chose (no drinks).", "{n} children come with them and are counted at the menus their parents chose (no drinks).")}`}
      {teamMenus.total > 0 &&
        ` ${tn(teamMenus.total, "The restaurant also serves {n} menu to the vendors' teams (entertainment, photo + video).", "The restaurant also serves {n} menus to the vendors' teams (entertainment, photo + video).")}`}
    </p>
  );
}

/** The budget page's two big numbers, the venues in them, and what they were worked out from. */
export function BudgetTotals({ report, estimate }: { report: ExpenseReport; estimate: ExpenseReport }) {
  const { exchangeRate, formatMoney } = usePlanner();
  return (
    <>
      <div className="expense-total-panel">
        <div className="expense-total-copy">
          <p className="eyebrow">{t("BUDGET SO FAR")}</p>
          <strong>{formatMoney(report.total)}</strong>
          <span>{soFarText(report)}</span>
          <p className="eyebrow">{t("ESTIMATED VALUE")}</p>
          <strong className="expense-estimate">{formatMoney(estimate.total)}</strong>
          <span>{estimateText(estimate, report)}</span>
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
