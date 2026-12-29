"use client";

import { saveCurrencyChoice } from "@/shared/client/currency";
import { CURRENCIES, type Currency } from "@/shared/domain/currency";
import { t } from "@/shared/i18n";

import { rateNote, usePlanner } from "@/shared/ui/PlannerContext";

const NAMES: Record<Currency, string> = { RON: "Romanian lei", EUR: "Euro" };

/** RON / EUR for every amount in the app, a pill like the RO / EN switch. */
export function CurrencySwitch() {
  const { currency, exchangeRate } = usePlanner();
  return (
    <div className="lang-switch" role="radiogroup" aria-label={t("Currency")}>
      {CURRENCIES.map((option) => (
        <button
          key={option}
          type="button"
          role="radio"
          title={option === "EUR" && exchangeRate ? rateNote(exchangeRate) : t(NAMES[option])}
          aria-checked={currency === option}
          className={currency === option ? "is-active" : undefined}
          onClick={() => saveCurrencyChoice(option)}
        >
          {option}
        </button>
      ))}
    </div>
  );
}
