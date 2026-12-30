"use client";

import { saveCurrencyChoice } from "@/shared/client/currency";
import { CURRENCIES, type Currency } from "@/shared/domain/currency";
import { t } from "@/shared/i18n";

import { rateNote, usePlanner } from "@/shared/ui/PlannerContext";
import { RadioGroup } from "@/shared/ui/RadioGroup";

const NAMES: Record<Currency, string> = { RON: "Romanian lei", EUR: "Euro" };

/** RON / EUR for every amount in the app, a pill like the RO / EN switch. */
export function CurrencySwitch() {
  const { currency, exchangeRate } = usePlanner();
  return (
    <RadioGroup
      className="lang-switch"
      aria-label={t("Currency")}
      chosen={currency}
      onPick={saveCurrencyChoice}
      options={CURRENCIES.map((option) => ({
        value: option,
        content: option,
        title: option === "EUR" && exchangeRate ? rateNote(exchangeRate) : t(NAMES[option]),
      }))}
    />
  );
}
