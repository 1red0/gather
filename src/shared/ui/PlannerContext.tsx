"use client";

import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";

import { api } from "@/shared/client/api";
import { currencyChoice, DEFAULT_CURRENCY, onCurrencyChoice } from "@/shared/client/currency";
import { formatDate } from "@/shared/client/format";
import { formatRate, formatRonIn } from "@/shared/client/money";
import { FALLBACK_RATE, type Currency, type ExchangeRate } from "@/shared/domain/currency";
import type { ReceiptAccess } from "@/shared/domain/enums";
import { t } from "@/shared/i18n";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { useOnReturn } from "@/shared/hooks/useOnReturn";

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
  /** Sees prices, payments, the budget and gifts. True until it is known: the server leaves them out anyway. */
  seesBudget: boolean;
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
  if (source === "Demo") return t("1 EUR = {rate} RON, a made-up rate for the demo.", { rate: formatRate(rate, 2) });
  return source === "Fallback"
    ? t("Exchange-rate provider unavailable; using fallback rate 1 EUR = {rate} RON.", { rate: formatRate(rate, 2) })
    : t("EUR/RON rate: 1 EUR = {rate} RON · {source} · {date}", {
        rate: formatRate(rate),
        source: t(source),
        date: formatDate(date),
      });
}

type Account = Pick<
  PlannerPreferences,
  | "canEdit"
  | "isAdmin"
  | "isMaster"
  | "receipts"
  | "seesBudget"
  | "username"
  | "email"
  | "wedding"
  | "demo"
  | "reloadAccount"
>;

/** Today's BNR rate, or an old one when it can't be had. */
const loadRate = () => api<ExchangeRate>("/api/v1/exchange-rate").catch(() => FALLBACK_RATE);

export function PlannerProvider({
  children,
  canEdit,
  isAdmin,
  isMaster,
  receipts,
  seesBudget,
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
  const { data: exchangeRate, reload } = useLoaded(loadRate);
  useOnReturn(reload);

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
      seesBudget,
      username,
      email,
      wedding,
      demo,
      reloadAccount,
    }),
    [
      currency,
      exchangeRate,
      canEdit,
      isAdmin,
      isMaster,
      receipts,
      seesBudget,
      username,
      email,
      wedding,
      demo,
      reloadAccount,
    ],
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
