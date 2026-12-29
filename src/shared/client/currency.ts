/**
 * The currency amounts are shown in. Kept in a cookie, as the language and the
 * theme are, so it belongs to this browser and is the same on every page.
 */
import { CURRENCIES, type Currency } from "@/shared/domain/currency";

export const DEFAULT_CURRENCY: Currency = "RON";
const CURRENCY_COOKIE = "gather.currency";
const CURRENCY_EVENT = "gather:currency";

/** The saved choice in a cookie header; anything unknown counts as RON. */
export function currencyChoice(cookies: string): Currency {
  const value = cookies
    .split("; ")
    .find((cookie) => cookie.startsWith(`${CURRENCY_COOKIE}=`))
    ?.slice(CURRENCY_COOKIE.length + 1);
  return CURRENCIES.find((currency) => currency === value) ?? DEFAULT_CURRENCY;
}

export function saveCurrencyChoice(currency: Currency): void {
  document.cookie = `${CURRENCY_COOKIE}=${currency}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  window.dispatchEvent(new Event(CURRENCY_EVENT));
}

/** For useSyncExternalStore: tells React when the choice changes. */
export function onCurrencyChoice(listener: () => void): () => void {
  window.addEventListener(CURRENCY_EVENT, listener);
  return () => window.removeEventListener(CURRENCY_EVENT, listener);
}
