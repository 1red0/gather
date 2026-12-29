"use client";

import { useState } from "react";

import { choiceLabel } from "@/lib/client/resources";
import { pickVenue, type PickedVenues, type VenueComparison, type VenueOption } from "@/lib/client/venue-choice";
import type { BudgetComparison } from "@/lib/client/wedding-budget";
import { t, tServer } from "@/lib/i18n";

import { PlaceIcon } from "./EventInfo";
import { PanelTitle } from "./PageTitle";
import { usePlanner } from "./PlannerContext";
import { useToast } from "./Toast";

/** The budget page's panel for weddings with several venues of a type: what each would cost, and which one counts. */
export function VenueComparisonPanel({
  comparisons,
  picked,
  compare,
  onPicked,
}: {
  comparisons: VenueComparison[];
  picked: PickedVenues;
  /** A total against the wedding's budget; null without a budget. */
  compare: (total: number) => BudgetComparison | null;
  onPicked: () => void;
}) {
  const { canEdit, formatMoney } = usePlanner();
  const showToast = useToast();
  const [saving, setSaving] = useState(false);
  if (!comparisons.length) return null;

  async function pick(type: VenueComparison["type"], id: number | null, message: string, before?: number | null) {
    setSaving(true);
    try {
      await pickVenue(type, id);
      onPicked();
      showToast(
        message,
        false,
        before === undefined ? undefined : { label: t("Undo"), onClick: () => pick(type, before, t("Change undone.")) },
      );
    } catch (failure) {
      showToast(tServer((failure as Error).message), true);
    } finally {
      setSaving(false);
    }
  }

  const difference = (option: VenueOption, counted: VenueOption) => {
    const amount = option.total - counted.total;
    if (option === counted || counted.cost === null || Math.abs(amount) < 0.5) return null;
    return t(amount > 0 ? "{amount} more" : "{amount} less", { amount: formatMoney(Math.abs(amount)) });
  };

  return (
    <section className="insight-panel expense-lines venue-comparison">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">{t("BEFORE YOU DECIDE")}</p>
          <PanelTitle icon="venues">{t("Compare venues")}</PanelTitle>
        </div>
      </div>
      <p className="venue-comparison-note">
        {t(
          "Only one venue of each type is in the total: the one picked here or on the Event page, which is also the one guests see on their RSVP links.",
        )}
      </p>
      {comparisons.map(({ type, options }) => {
        const counted = options.find((option) => option.counted)!;
        const isPicked = counted.venue.id === picked[type];
        return (
          <div className="venue-comparison-type" key={type}>
            <h3>
              <PlaceIcon kind={type} />
              {choiceLabel("venue_type", type)}
            </h3>
            {!isPicked && (
              <p className="venue-comparison-note">{t("None is picked yet, so the first one added counts for now.")}</p>
            )}
            <div className="table-scroll">
              <table className="records-table expense-table">
                <thead>
                  <tr>
                    <th scope="col">{t("Venue")}</th>
                    <th scope="col">{t("Its cost")}</th>
                    <th scope="col">{t("Wedding total with it")}</th>
                    {canEdit && <th scope="col">{t("Actions")}</th>}
                  </tr>
                </thead>
                <tbody>
                  {options.map((option) => {
                    const against = compare(option.total);
                    const apart = difference(option, counted);
                    return (
                      <tr key={option.venue.id}>
                        <td data-label={t("Venue")}>
                          <span className="venue-option-name">
                            {option.venue.name}
                            {option.counted && (
                              <span className={`pay-badge ${isPicked ? "is-paid" : "is-partial"}`}>
                                {isPicked ? t("In the total") : t("Counts for now")}
                              </span>
                            )}
                          </span>
                        </td>
                        <td data-label={t("Its cost")}>
                          {option.cost === null ? (
                            <span className="cell-muted">{t("Not priced")}</span>
                          ) : (
                            formatMoney(option.cost)
                          )}
                        </td>
                        <td data-label={t("Wedding total with it")}>
                          {option.cost === null ? (
                            <span className="cell-muted">{t("Not known yet")}</span>
                          ) : (
                            <span className="venue-option-total">
                              <strong>{formatMoney(option.total)}</strong>
                              {apart && <small>{apart}</small>}
                              {option.paidElsewhere > 0 && (
                                <small>
                                  {t("Includes {amount} already paid to another venue", {
                                    amount: formatMoney(option.paidElsewhere),
                                  })}
                                </small>
                              )}
                              {against && (
                                <small className={against.over > 0 ? "is-over" : undefined}>
                                  {against.over > 0
                                    ? t("Over budget by {amount}", { amount: formatMoney(against.over) })
                                    : t("{amount} left in the budget", { amount: formatMoney(against.left) })}
                                </small>
                              )}
                            </span>
                          )}
                        </td>
                        {canEdit && (
                          <td
                            className={`cell-actions${option.counted && isPicked ? " is-empty" : ""}`}
                            data-label={t("Actions")}
                          >
                            {!(option.counted && isPicked) && (
                              <button
                                className="button button-secondary"
                                type="button"
                                disabled={saving}
                                aria-label={t("Pick {name}", { name: option.venue.name })}
                                onClick={() =>
                                  pick(
                                    type,
                                    option.venue.id,
                                    t("{name} is now in the total.", { name: option.venue.name }),
                                    picked[type],
                                  )
                                }
                              >
                                {t("Pick")}
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
    </section>
  );
}
