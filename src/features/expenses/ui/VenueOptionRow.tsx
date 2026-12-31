"use client";

import { t, tn } from "@/shared/i18n";
import { usePlanner } from "@/shared/ui/PlannerContext";

import { pricePerPerson } from "../model/restaurant-prices";
import type { VenueOption } from "../model/venue-choice";
import type { BudgetComparison } from "../model/wedding-budget";
import { budgetText } from "./BudgetLine";
import { Money } from "./Money";

/** "500 RON more" than the venue that counts now; nothing for that one, or when they cost the same. */
function useDifference(option: VenueOption, counted: VenueOption) {
  const { formatMoney } = usePlanner();
  const amount = option.total - counted.total;
  if (option === counted || counted.cost === null || Math.abs(amount) < 0.5) return null;
  const shown = formatMoney(Math.abs(amount));
  return amount > 0 ? t("{amount} more", { amount: shown }) : t("{amount} less", { amount: shown });
}

/** What the whole wedding would cost with this venue, and how that compares. */
function TotalWithIt({
  option,
  counted,
  against,
}: {
  option: VenueOption;
  counted: VenueOption;
  against: BudgetComparison | null;
}) {
  const { formatMoney } = usePlanner();
  const difference = useDifference(option, counted);
  if (option.cost === null) return <span className="cell-muted">{t("Not known yet")}</span>;
  return (
    <span className="venue-option-total">
      <strong>{formatMoney(option.total)}</strong>
      {difference && <small>{difference}</small>}
      {option.paidElsewhere > 0 && (
        <small>
          {t("Includes {amount} already paid to another venue", { amount: formatMoney(option.paidElsewhere) })}
        </small>
      )}
      {against && (
        <small className={against.over > 0 ? "is-over" : undefined}>{budgetText(against, formatMoney)}</small>
      )}
    </span>
  );
}

/** How many people it holds, and that they don't all have a place. */
function Room({ option: { venue, fits } }: { option: VenueOption }) {
  if (venue.capacity === null) return <span className="cell-muted">{t("Not set")}</span>;
  return (
    <span className="venue-option-total">
      {tn(venue.capacity, "{n} guest", "{n} guests")}
      {fits === false && <small className="is-over">{t("Not everyone fits")}</small>}
    </span>
  );
}

/** A guest's standard menu and drinks. */
function PerPerson({ option: { venue } }: { option: VenueOption }) {
  const { formatMoney } = usePlanner();
  const price = pricePerPerson(venue);
  if (!price) return <span className="cell-muted">{t("Not set")}</span>;
  return (
    <span className="venue-option-total">
      {formatMoney(price.total)}
      <small>{price.hasDrinks ? t("menu and drinks") : t("only the menu, no price for drinks")}</small>
    </span>
  );
}

/** One of the venues to choose between. */
export function VenueOptionRow({
  option,
  counted,
  isPicked,
  against,
  busy,
  onPick,
}: {
  option: VenueOption;
  /** The one of its type that counts in the total now. */
  counted: VenueOption;
  /** True when that one was picked, not only the first added. */
  isPicked: boolean;
  against: BudgetComparison | null;
  busy: boolean;
  onPick: () => void;
}) {
  const { canEdit } = usePlanner();
  const { name } = option.venue;
  const isChosen = option.counted && isPicked;
  return (
    <tr>
      <td data-label={t("Venue")}>
        <span className="venue-option-name">
          {name}
          {option.counted && (
            <span className={`pay-badge ${isPicked ? "is-paid" : "is-partial"}`}>
              {isPicked ? t("In the total") : t("Counts for now")}
            </span>
          )}
        </span>
      </td>
      <td data-label={t("Holds")}>
        <Room option={option} />
      </td>
      {option.venue.venue_type === "restaurant" && (
        <td data-label={t("Per person")}>
          <PerPerson option={option} />
        </td>
      )}
      <td data-label={t("Its cost")}>
        <Money amount={option.cost} />
      </td>
      <td data-label={t("Already paid")}>
        <Money amount={option.paid} />
      </td>
      <td data-label={t("Wedding total with it")}>
        <TotalWithIt option={option} counted={counted} against={against} />
      </td>
      {canEdit && (
        <td className={`cell-actions${isChosen ? " is-empty" : ""}`} data-label={t("Actions")}>
          {!isChosen && (
            <button
              className="button button-secondary"
              type="button"
              disabled={busy}
              aria-label={t("Pick {name}", { name })}
              onClick={onPick}
            >
              {t("Pick")}
            </button>
          )}
        </td>
      )}
    </tr>
  );
}
