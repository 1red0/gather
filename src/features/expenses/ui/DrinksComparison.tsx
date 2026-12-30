"use client";

import { drinksDifference, type DrinksPrice } from "../model/restaurant-prices";
import { formatAmount } from "@/shared/client/money";
import type { Currency } from "@/shared/domain/currency";
import { t, tn } from "@/shared/i18n";

/** The real drinks price per person next to the estimated one, once the final price is entered. */
export function DrinksComparison({
  drinks,
  guests,
  currency,
}: {
  drinks: DrinksPrice;
  guests: number;
  currency: Currency;
}) {
  if (drinks.final == null) return null;
  const money = (value: number) => formatAmount(value, currency);
  const difference = drinksDifference(drinks, money);
  return (
    <div className="drinks-comparison" role="group" aria-label={t("Drinks per person")}>
      <dl>
        <div>
          <dt>{t("Estimated per person")}</dt>
          <dd>{drinks.perPerson == null ? t("Not set") : money(drinks.perPerson)}</dd>
        </div>
        <div>
          <dt>{t("Real per person")}</dt>
          <dd>{drinks.realPerPerson == null ? "—" : money(drinks.realPerPerson)}</dd>
        </div>
      </dl>
      {difference && <strong>{difference}</strong>}
      <small className="field-hint">
        {guests > 0
          ? tn(
              guests,
              "The final price split between the {n} guest who replied yes, without children.",
              "The final price split between the {n} guests who replied yes, without children.",
            )
          : t("No confirmed guests yet")}
      </small>
    </div>
  );
}
