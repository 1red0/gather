"use client";

import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";

import { api } from "@/lib/client/api";
import { currencyChoice, DEFAULT_CURRENCY, onCurrencyChoice } from "@/lib/client/currency";
import { FALLBACK_RATE, formatRonIn, type Currency, type ExchangeRate } from "@/lib/domain/currency";
import type { ReceiptAccess } from "@/lib/domain/enums";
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
  /** May manage the accounts (Members page). */
  isAdmin: boolean;
  /** The master account: opens every wedding and manages every account. */
  isMaster: boolean;
  /** What this account may do with receipts; "none" until it is known. */
  receipts: ReceiptAccess;
  /** The signed-in account's name; null until it is known. */
  username: string | null;
  /** The account's email, null while it has none; undefined until it is known. */
  email: string | null | undefined;
  /** The wedding that is open; null until it is known, or when they are in none. */
  wedding: { id: number; name: string } | null;
  /** A visitor trying the app with an invented wedding (/demo): no account, and nothing is kept. */
  demo?: boolean;
  /** Asks the server again what this account may do. */
  reloadAccount: () => void;
}

const PlannerContext = createContext<PlannerPreferences | null>(null);

/** The rate as a sentence, with its source and day. */
export function rateNote({ rate, date, source }: ExchangeRate): string {
  if (source === "Demo") return t("1 EUR = {rate} RON, a made-up rate for the demo.", { rate: rate.toFixed(2) });
  return source === "Fallback"
    ? t("Exchange-rate provider unavailable; using fallback rate 1 EUR = {rate} RON.", { rate: rate.toFixed(2) })
    : t("EUR/RON rate: 1 EUR = {rate} RON · {source} · {date}", {
        rate: rate.toFixed(4),
        source: t(source),
        date: String(date),
      });
}

type Account = Pick<
  PlannerPreferences,
  "canEdit" | "isAdmin" | "isMaster" | "receipts" | "username" | "email" | "wedding" | "demo" | "reloadAccount"
>;

export function PlannerProvider({
  children,
  canEdit,
  isAdmin,
  isMaster,
  receipts,
  username,
  email,
  wedding,
  demo = false,
  reloadAccount,
}: Account & { children: ReactNode }) {
  const currency = useSyncExternalStore(
    onCurrencyChoice,
    () => currencyChoice(document.cookie),
    () => DEFAULT_CURRENCY,
  );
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
        if (currency === "EUR" && !exchangeRate) return "… €";
        return formatRonIn(amount, currency, exchangeRate?.rate ?? FALLBACK_RATE.rate);
      },
      canEdit,
      isAdmin,
      isMaster,
      receipts,
      username,
      email,
      wedding,
      demo,
      reloadAccount,
    }),
    [currency, exchangeRate, canEdit, isAdmin, isMaster, receipts, username, email, wedding, demo, reloadAccount],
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
