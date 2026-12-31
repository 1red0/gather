/** The message a guest gets their link with. */
import { translator, type Lang } from "@/shared/i18n";

const NAMES = "{names}";
const LINK = "{link}";

/** Whom a message is for, and what it says of them. */
export interface Addressee {
  /** "Ana", or "Ana and Dan" for two who share a link. */
  names: string[];
  phone: string | null;
  /** Their RSVP link. */
  url: string;
}

/** The link opens in Romanian or English by the guest's phone; in a message in English it says so itself. */
const linkIn = (lang: Lang, url: string) => (lang === "en" ? `${url}?lang=en` : url);

const namesIn = (lang: Lang, names: string[]) =>
  names.length > 1 ? translator(lang)("{a} and {b}", { a: names[0] ?? "", b: names[1] ?? "" }) : (names[0] ?? "");

/** The usual words, with the couple's names under them when they are known. */
function usualPattern(lang: Lang, couple: string | null): string {
  const t = translator(lang);
  const words = t(
    "Hello, {names}! We're getting married and we'd love to have you with us. Your invitation, where you can also answer: {link}",
  );
  return couple ? `${words}\n\n${couple}` : words;
}

/** The message for a guest: the usual one, or the pattern the couple wrote for everyone. */
export const messageFor = (
  { names, url }: Addressee,
  lang: Lang,
  { couple, pattern }: { couple: string | null; pattern?: string | undefined },
): string =>
  (pattern ?? usualPattern(lang, couple))
    .replace(NAMES, () => namesIn(lang, names))
    .replace(LINK, () => linkIn(lang, url));

/**
 * What the couple changed, for the next guests too. Null when the guest's names
 * or link aren't in it as they were: it was meant for this guest alone.
 */
export function patternOf(message: string, { names, url }: Addressee, lang: Lang): string | null {
  const [who, link] = [namesIn(lang, names), linkIn(lang, url)];
  if (!message.includes(who) || !message.includes(link)) return null;
  // The link first: a short name could be part of it.
  return message.replace(link, LINK).replace(who, NAMES);
}

/** A phone number as WhatsApp takes it, with its country; null when that isn't known. One without it is Romanian. */
function internationalNumber(phone: string | null): string | null {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (phone?.trim().startsWith("+")) return digits;
  if (digits.startsWith("00")) return digits.slice(2);
  return /^0\d{9}$/.test(digits) ? `4${digits}` : null;
}

/** Whether WhatsApp opens at the guest's chat, not at a list to pick them from. */
export const hasChat = ({ phone }: Addressee): boolean => internationalNumber(phone) !== null;

/** Opens WhatsApp with the message written, ready to send. */
export const whatsAppUrl = ({ phone }: Addressee, message: string): string =>
  `https://wa.me/${internationalNumber(phone) ?? ""}?text=${encodeURIComponent(message)}`;
