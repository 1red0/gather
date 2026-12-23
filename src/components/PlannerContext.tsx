"use client";

import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";

import { api } from "@/lib/client/api";
import { currencyChoice, DEFAULT_CURRENCY, onCurrencyChoice } from "@/lib/client/currency";
import { FALLBACK_RATE, type Currency, type ExchangeRate } from "@/lib/domain/currency";
import { t } from "@/lib/i18n";

interface PlannerPreferences {
  currency: Currency;
  /** Null until the server answers. */
  exchangeRate: ExchangeRate | null;
  /** Writes a RON amount in the chosen currency ("… €" while the rate is on its way). */
  formatMoney: (ronAmount: number) => string;
  /**
   * False for a view-only account (the godparents'), and until the account is
   * known: edit controls stay hidden. The server refuses their changes anyway.
   */
  canEdit: boolean;
  /** The signed-in account's name; null until it is known. */
  username: string | null;
}

const PlannerContext = createContext<PlannerPreferences | null>(null);

const ronFormat = new Intl.NumberFormat("ro-RO", { style: "currency", currency: "RON" });
const eurFormat = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });

/** The rate as a sentence, with its source and day. */
export function rateNote({ rate, date, source }: ExchangeRate): string {
  return source === "Fallback"
    ? t("Exchange-rate provider unavailable; using fallback rate 1 EUR = {rate} RON.", { rate: rate.toFixed(2) })
    : t("EUR/RON rate: 1 EUR = {rate} RON · {source} · {date}", { rate: rate.toFixed(4), source: t(source), date: String(date) });
}

export function PlannerProvider({ children, canEdit, username }: { children: ReactNode; canEdit: boolean; username: string | null }) {
  const currency = useSyncExternalStore(onCurrencyChoice, () => currencyChoice(document.cookie), () => DEFAULT_CURRENCY);
  const [exchangeRate, setExchangeRate] = useState<ExchangeRate | null>(null);

  useEffect(() => {
    let cancelled = false;
    api<ExchangeRate>("/api/v1/exchange-rate")
      .then((rate) => !cancelled && setExchangeRate(rate))
      .catch(() => !cancelled && setExchangeRate(FALLBACK_RATE));
    return () => {
      cancelled = true;
    };
  }, []);

  const value = useMemo<PlannerPreferences>(
    () => ({
      currency,
      exchangeRate,
      formatMoney: (amount) => {
        if (currency === "RON") return ronFormat.format(amount);
        return exchangeRate ? eurFormat.format(amount / exchangeRate.rate) : "… €";
      },
      canEdit,
      username,
    }),
    [currency, exchangeRate, canEdit, username],
  );

  return <PlannerContext.Provider value={value}>{children}</PlannerContext.Provider>;
}

export function usePlanner(): PlannerPreferences {
  const context = useContext(PlannerContext);
  if (!context) throw new Error("usePlanner must be used inside <PlannerProvider>");
  return context;
}

/** True when the signed-in account may change the plan (see PlannerPreferences.canEdit). */
export function useCanEdit(): boolean {
  return usePlanner().canEdit;
}
