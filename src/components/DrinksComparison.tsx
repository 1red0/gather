"use client";

import { drinksDifference, type DrinksPrice } from "@/lib/client/expenses";
import { formatIn } from "@/lib/client/item-money";
import type { Currency } from "@/lib/domain/currency";
import { t, tn } from "@/lib/i18n";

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
  const money = (value: number) => formatIn(value, currency);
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
