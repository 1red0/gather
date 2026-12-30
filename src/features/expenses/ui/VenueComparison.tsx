"use client";

import { choiceLabel } from "@/features/records/model/choices";
import { t } from "@/shared/i18n";
import { PanelHeading } from "@/shared/ui/Panel";
import { PlaceIcon } from "@/shared/ui/PlaceIcon";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { itemAt } from "@/shared/item-at";

import { useVenuePick } from "../hooks/useVenuePick";
import type { PickedVenues, VenueComparison } from "../model/venue-choice";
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
              <th scope="col">{t("Its cost")}</th>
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
  comparisons,
  picked,
  compare,
  onPicked,
}: {
  comparisons: VenueComparison[];
  picked: PickedVenues;
  compare: CompareTotal;
  onPicked: () => void;
}) {
  const { busy, pick } = useVenuePick(picked, onPicked);
  if (!comparisons.length) return null;
  return (
    <section className="insight-panel expense-lines venue-comparison">
      <PanelHeading eyebrow={t("BEFORE YOU DECIDE")} icon="venues" title={t("Compare venues")} />
      <p className="venue-comparison-note">
        {t(
          "Only one venue of each type is in the total: the one picked here or on the Event page, which is also the one guests see on their RSVP links.",
        )}{" "}
        {t("The costs here are the estimate: guests who haven't answered are counted too.")}
      </p>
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
