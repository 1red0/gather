"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

const FALLBACK_RON_PER_EUR = 5.34;

export type Currency = "RON" | "EUR";

export interface ExchangeRate {
  rate: number;
  date: string | null;
  source: "Frankfurter" | "Fallback";
}

interface PlannerPreferences {
  currency: Currency;
  setCurrency: (currency: Currency) => void;
  exchangeRate: ExchangeRate;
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

export function PlannerProvider({ children, canEdit, username }: { children: ReactNode; canEdit: boolean; username: string | null }) {
  const [currency, setCurrency] = useState<Currency>("RON");
  const [exchangeRate, setExchangeRate] = useState<ExchangeRate>({ rate: FALLBACK_RON_PER_EUR, date: null, source: "Fallback" });

  useEffect(() => {
    let cancelled = false;
    fetch("https://api.frankfurter.dev/v1/latest?base=EUR&symbols=RON")
      .then(async (response) => {
        if (!response.ok) throw new Error(`Exchange rate request failed (${response.status})`);
        const data = await response.json();
        const rate = Number(data?.rates?.RON);
        if (!Number.isFinite(rate) || rate <= 0 || !data.date) throw new Error("Exchange rate response was invalid");
        if (!cancelled) setExchangeRate({ rate, date: data.date, source: "Frankfurter" });
      })
      .catch((error) => console.warn("Using the fallback EUR/RON rate:", error));
    return () => {
      cancelled = true;
    };
  }, []);

  const value = useMemo<PlannerPreferences>(
    () => ({
      currency,
      setCurrency,
      exchangeRate,
      formatMoney: (amount) => (currency === "EUR" ? eurFormat.format(amount / exchangeRate.rate) : ronFormat.format(amount)),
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
