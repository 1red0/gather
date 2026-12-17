"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

const FALLBACK_RON_PER_EUR = 5.34;
const VENUE_STORAGE_KEY = "gather.selectedVenueId";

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
  /** The venue included in cost estimates ("" for none), remembered in localStorage. */
  venueId: string;
  setVenueId: (venueId: string) => void;
  formatMoney: (ronAmount: number) => string;
}

const PlannerContext = createContext<PlannerPreferences | null>(null);

const ronFormat = new Intl.NumberFormat("ro-RO", { style: "currency", currency: "RON" });
const eurFormat = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });

export function PlannerProvider({ children }: { children: ReactNode }) {
  const [currency, setCurrency] = useState<Currency>("RON");
  const [exchangeRate, setExchangeRate] = useState<ExchangeRate>({ rate: FALLBACK_RON_PER_EUR, date: null, source: "Fallback" });
  const [venueId, setVenueIdState] = useState<string>("");

  useEffect(() => {
    // Read after hydration so server and client render the same markup.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setVenueIdState(localStorage.getItem(VENUE_STORAGE_KEY) ?? "");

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

  const setVenueId = useCallback((id: string) => {
    setVenueIdState(id);
    if (id) localStorage.setItem(VENUE_STORAGE_KEY, id);
    else localStorage.removeItem(VENUE_STORAGE_KEY);
  }, []);

  const value = useMemo<PlannerPreferences>(
    () => ({
      currency,
      setCurrency,
      exchangeRate,
      venueId,
      setVenueId,
      formatMoney: (amount) => (currency === "EUR" ? eurFormat.format(amount / exchangeRate.rate) : ronFormat.format(amount)),
    }),
    [currency, exchangeRate, venueId, setVenueId],
  );

  return <PlannerContext.Provider value={value}>{children}</PlannerContext.Provider>;
}

export function usePlanner(): PlannerPreferences {
  const context = useContext(PlannerContext);
  if (!context) throw new Error("usePlanner must be used inside <PlannerProvider>");
  return context;
}
