/** Amounts as people write them: how one typed is read, and how one is shown. */
import { convertRon, type Currency } from "@/shared/domain/currency";
import { MAX_AMOUNT } from "@/shared/domain/price";
import { currentLang, locale, t, type Lang } from "@/shared/i18n";

const format = (language: string, currency: Currency) =>
  new Intl.NumberFormat(language, { style: "currency", currency });

/** One way of writing money in each language, on every screen and in the PDFs. German puts "€" where Romanians do; ro-RO writes "EUR". */
const FORMATS: Record<Lang, Record<Currency, Intl.NumberFormat>> = {
  ro: { RON: format("ro-RO", "RON"), EUR: format("de-DE", "EUR") },
  en: { RON: format("en-GB", "RON"), EUR: format("en-GB", "EUR") },
};

/** An amount in its own currency: "5.000,00 RON", "1.000,00 €"; in English "RON 5,000.00", "€1,000.00". */
export const formatAmount = (amount: number, currency: Currency) => FORMATS[currentLang()][currency].format(amount);

/** Writes a RON amount in a currency. */
export const formatRonIn = (ron: number, currency: Currency, ronPerEur: number) =>
  formatAmount(convertRon(ron, currency, ronPerEur), currency);

/** RON for one euro: "5,3491". */
export const formatRate = (rate: number, digits = 4) =>
  rate.toLocaleString(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** "5.000", "30.000,50": thousands in groups of three. The same with the comma and the dot swapped. */
const GROUPED = [/^([1-9]\d{0,2}(?:\.\d{3})+)(?:,(\d{0,2}))?$/, /^([1-9]\d{0,2}(?:,\d{3})+)(?:\.(\d{0,2}))?$/];
/** "5000", "90,5", "90.50" */
const PLAIN = /^(\d+)(?:[.,](\d{0,2}))?$/;

/**
 * The amount typed in a money field; null when it is empty, NaN when it isn't
 * an amount. Money has no thousandths, so three digits after a dot or a comma
 * are thousands: "5.000" is five thousand, whatever the language.
 */
export function readAmount(typed: string): number | null {
  if (!typed.trim()) return null;
  const text = typed.replace(/lei|ron|eur|€|\s/gi, "");
  const match = [...GROUPED, PLAIN].map((pattern) => pattern.exec(text)).find((found) => found !== null);
  if (!match) return Number.NaN;
  const [, whole = "", decimals] = match;
  return Number(`${whole.replace(/\D/g, "")}.${decimals || "0"}`);
}

/** The amount typed, to calculate with while the form is filled in; null when there is none yet. */
export function knownAmount(typed: string): number | null {
  const amount = readAmount(typed);
  return Number.isNaN(amount) ? null : amount;
}

/** A saved amount as a money field starts with it, in the way `readAmount` reads back: "5000", "90,5". */
export const typedAmount = (amount: unknown): string =>
  typeof amount === "number"
    ? String(Math.round(amount * 100) / 100).replace(".", currentLang() === "ro" ? "," : ".")
    : "";

/** Why what was typed can't be saved; null when it can. */
export function amountProblem(typed: string, aboveZero = false): string | null {
  const amount = readAmount(typed);
  if (amount === null) return null;
  if (Number.isNaN(amount)) return t("Write the amount as 5000 or 5.000,50.");
  if (amount > MAX_AMOUNT) return t("At most {most}.", { most: MAX_AMOUNT.toLocaleString(locale()) });
  return aboveZero && amount === 0 ? t("Fill in an amount more than 0.") : null;
}
