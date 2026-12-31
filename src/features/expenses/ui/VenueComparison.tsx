"use client";

import { choiceLabel } from "@/features/records/model/choices";
import type { PlannerData } from "@/shared/domain/records";
import { t, tn } from "@/shared/i18n";
import { PanelHeading } from "@/shared/ui/Panel";
import { PlaceIcon } from "@/shared/ui/PlaceIcon";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { itemAt } from "@/shared/item-at";

import { useGuestCount } from "../hooks/useGuestCount";
import { useVenuePick } from "../hooks/useVenuePick";
import { compareVenues, type PickedVenues, type VenueComparison } from "../model/venue-choice";
import type { BudgetComparison } from "../model/wedding-budget";
import { VenueOptionRow } from "./VenueOptionRow";

/** A total against the wedding's budget; null without a budget. */
type CompareTotal = (total: number) => BudgetComparison | null;

/** The venues of one type, and what each would cost. */
function TypeComparison({
  comparison: { type, options },
  picked,
  compare,
  busy,
  onPick,
}: {
  comparison: VenueComparison;
  picked: PickedVenues;
  compare: CompareTotal;
  busy: boolean;
  onPick: ReturnType<typeof useVenuePick>["pick"];
}) {
  const { canEdit } = usePlanner();
  const counted = options.find((option) => option.counted) ?? itemAt(options, 0);
  const isPicked = counted.venue.id === picked[type];
  return (
    <div className="venue-comparison-type">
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
              <th scope="col">{t("Holds")}</th>
              {type === "restaurant" && <th scope="col">{t("Per person")}</th>}
              <th scope="col">{t("Its cost")}</th>
              <th scope="col">{t("Already paid")}</th>
              <th scope="col">{t("Wedding total with it")}</th>
              {canEdit && <th scope="col">{t("Actions")}</th>}
            </tr>
          </thead>
          <tbody>
            {options.map((option) => (
              <VenueOptionRow
                key={option.venue.id}
                option={option}
                counted={counted}
                isPicked={isPicked}
                against={compare(option.total)}
                busy={busy}
                onPick={() => void onPick(type, option.venue)}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** The budget page's panel for weddings with several venues of a type: what each would cost, and which one counts. */
export function VenueComparisonPanel({
  data,
  expected,
  picked,
  compare,
  onPicked,
}: {
  /** With its amounts in RON. */
  data: PlannerData;
  /** How many come if everyone who hasn't answered comes too. */
  expected: number;
  picked: PickedVenues;
  compare: CompareTotal;
  onPicked: () => void;
}) {
  const { busy, pick } = useVenuePick(picked, onPicked);
  const guests = useGuestCount();
  const comparisons = compareVenues(data, guests.count);
  if (!comparisons.length) return null;
  return (
    <section className="insight-panel expense-lines venue-comparison">
      <PanelHeading eyebrow={t("BEFORE YOU DECIDE")} icon="venues" title={t("Compare venues")} />
      <p className="venue-comparison-note">
        {t(
          "Only one venue of each type is in the total: the one picked here or on the Event page, which is also the one guests see on their RSVP links.",
        )}{" "}
        {guests.count === null
          ? t("The costs here are the estimate: guests who haven't answered are counted too.")
          : tn(
              guests.count,
              "The costs here are for {n} guest with a standard menu, whoever is on the list.",
              "The costs here are for {n} guests with a standard menu, whoever is on the list.",
            )}
      </p>
      <label className="form-field venue-comparison-guests">
        <span>{t("Compare for how many guests?")}</span>
        <input
          inputMode="numeric"
          autoComplete="off"
          placeholder={String(expected)}
          value={guests.typed}
          onChange={(event) => guests.type(event.target.value)}
        />
        <small className="field-hint">
          {tn(expected, "Empty: the {n} guest who may still come.", "Empty: the {n} guests who may still come.")}
        </small>
      </label>
      {comparisons.map((comparison) => (
        <TypeComparison
          key={comparison.type}
          comparison={comparison}
          picked={picked}
          compare={compare}
          busy={busy}
          onPick={pick}
        />
      ))}
    </section>
  );
}
