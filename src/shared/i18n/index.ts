/**
 * Interface language. The English text is the message key: `t("Guests")`
 * shows "Invitați" in Romanian and falls back to the English text when a
 * translation is missing. Romanian is the default; the choice is kept in a
 * cookie so it also applies to the public RSVP page.
 *
 * The API stays in English (it is the public contract); what it
 * refuses comes with a code, which the screens show in the reader's language
 * (`errorText()`, src/shared/client/error-text.ts).
 */
import { ro } from "./ro";

export type Lang = "ro" | "en";

export const LANGS: readonly Lang[] = ["ro", "en"];
export const DEFAULT_LANG: Lang = "ro";

// The language being rendered. Set by <LanguageProvider> before its children
// render; the server always renders the default language.
let current: Lang = DEFAULT_LANG;

export function currentLang(): Lang {
  return current;
}

export function setCurrentLang(lang: Lang): void {
  current = lang;
}

export function isLang(value: unknown): value is Lang {
  return value === "ro" || value === "en";
}

/** Locale for dates and numbers. */
export function locale(): string {
  return current === "ro" ? "ro-RO" : "en-GB";
}

type Vars = Record<string, string | number>;

/** "de " after a number of 20 and more: "20 de invitați", "101 invitați". */
function deAfter(count: number): string {
  const rest = count % 100;
  return rest >= 20 || (rest === 0 && count !== 0) ? "de " : "";
}

/** In Romanian, `{de}` goes by the number right before it. */
function fill(text: string, vars?: Vars): string {
  if (!vars) return text;
  const whole = text.replace(
    /(\{(\w+)\} )\{de\}/g,
    (_, before: string, name: string) => before + deAfter(Number(vars[name])),
  );
  return whole.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match));
}

/** Translates an English message; `{name}` placeholders are filled from `vars`. */
export function t(text: string, vars?: Vars): string {
  return fill(current === "ro" ? (ro[text] ?? text) : text, vars);
}

/** `t()` for one language, whatever is being rendered: for pages whose address says their language, which the server writes in it. */
export const translator =
  (lang: Lang) =>
  (text: string, vars?: Vars): string =>
    fill(lang === "ro" ? (ro[text] ?? text) : text, vars);

/**
 * A counted phrase: `tn(n, "{n} guest", "{n} guests")`. Romanian's plural
 * entries hold `{de}` after the number, for "20 de invitați".
 */
export function tn(count: number, one: string, many: string, vars?: Vars): string {
  return t(count === 1 ? one : many, { ...vars, n: count });
}
