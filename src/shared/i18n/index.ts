/**
 * Interface language. The English text is the message key: `t("Guests")`
 * shows "Invitați" in Romanian and falls back to the English text when a
 * translation is missing. Romanian is the default; the choice is kept in a
 * cookie so it also applies to the public RSVP page.
 *
 * The API stays in English (it is the public contract); the client passes
 * server messages through `t()` too.
 */
import { ro } from "./ro";

export type Lang = "ro" | "en";

export const LANGS: readonly Lang[] = ["ro", "en"];
export const DEFAULT_LANG: Lang = "ro";
export const LANG_COOKIE = "gather.lang";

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

function fill(text: string, vars?: Vars): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match));
}

/** Translates an English message; `{name}` placeholders are filled from `vars`. */
export function t(text: string, vars?: Vars): string {
  return fill(current === "ro" ? (ro[text] ?? text) : text, vars);
}

/** `t()` for one language, whatever is being rendered: for pages whose address says their language, which the server writes in it. */
export const translator =
  (lang: Lang) =>
  (text: string): string =>
    lang === "ro" ? (ro[text] ?? text) : text;

/**
 * A counted phrase: `tn(n, "{n} guest", "{n} guests")`. Romanian adds "de"
 * after 20 and more ("20 de invitați"): its plural entries use `{de}`.
 */
export function tn(count: number, one: string, many: string, vars?: Vars): string {
  const rest = count % 100;
  const de = current === "ro" && (rest >= 20 || (rest === 0 && count !== 0)) ? "de " : "";
  return t(count === 1 ? one : many, { ...vars, n: count, de });
}

const SERVER_PATTERNS: Array<[RegExp, string]> = [
  [/^Too many failed attempts\. Try again in (\d+) minutes?\.$/, "Too many failed attempts. Try again in {1} minutes."],
  [/^Too small: expected number to be >=(\S+)$/, "The number must be at least {1}"],
  [/^Too small: expected number to be >(\S+)$/, "The number must be more than {1}"],
  [/^Too big: expected number to be <=(\S+)$/, "The number must be at most {1}"],
  [/^Too big: expected string to have <=(\d+) characters$/, "The text can have at most {1} characters"],
  [/^Invalid (?:input|option|ISO date|URL)\b.*$/, "A value is not valid"],
  [/^Only one (.+) can be added$/, "Only one {1} can be added"],
  [/^Only one (.+) table is allowed$/, "Only one {1} table is allowed"],
  [/^A table has (\d+) to (\d+) seats$/, "A table has {1} to {2} seats"],
  [/^Table (\d+) already exists$/, "Table {1} already exists"],
  [/^Table (\d+) is kept for the wedding party table$/, "Table {1} is kept for the wedding party table"],
  [/^The wedding party table is always table (\d+)$/, "The wedding party table is always table {1}"],
  [/^A table number is from 1 to (\d+)$/, "A table number is from 1 to {1}"],
  [
    /^The wedding party table needs at least (\d+) seats for the couple and godparents$/,
    "The wedding party table needs at least {1} seats for the couple and godparents",
  ],
  [
    /^That makes (\d+) children, and a guest and their plus-one can bring at most (\d+) together\. Lower the number of children first\.$/,
    "That makes {1} children, and a guest and their plus-one can bring at most {2} together. Lower the number of children first.",
  ],
  [
    /^Your account has reached its limit of weddings \((\d+)\)$/,
    "Your account has reached its limit of weddings ({1})",
  ],
  [
    /^This wedding's storage for receipts is full\. Permanently delete files you no longer need, or ask for more space at ([^\s@]+@[^\s@]+)\.$/,
    "This wedding's storage for receipts is full. Permanently delete files you no longer need, or ask for more space at {1}.",
  ],
];

/** One message in Romanian, or null when there is none for it. */
function serverMessage(message: string): string | null {
  if (ro[message]) return ro[message];
  for (const [pattern, key] of SERVER_PATTERNS) {
    const match = pattern.exec(message);
    if (match && ro[key]) return ro[key].replace(/\{(\d)\}/g, (_, index: string) => t(match[Number(index)]));
  }
  // Validation errors read "field: message".
  const field = /^[\w.]+: (.+)$/.exec(message);
  return field && serverMessage(field[1]);
}

/**
 * Translates a message from the API. Fixed messages are looked up as they
 * are; a few carry a value, matched by pattern. Unknown text is shown as is.
 */
export function tServer(message: string): string {
  if (current === "en") return message;
  const whole = serverMessage(message);
  if (whole) return whole;
  // Several fields refused at once: "field: message; field: message".
  const parts = message.split("; ").map(serverMessage);
  return parts.every((part) => part !== null) ? [...new Set(parts)].join("; ") : message;
}
