/** Phone numbers, emails and sites as links that call, write or open. */
import { plainText } from "@/shared/client/format";

/** What a phone dials; null for something that isn't a number, such as a note in the field. */
function dialled(phone: unknown): string | null {
  const digits = plainText(phone)
    .replace(/(?!^\s*\+)\D/g, "")
    .trim();
  return /^\+?\d{3,15}$/.test(digits) && !/\p{L}/u.test(plainText(phone)) ? digits : null;
}

const linkTo = (scheme: "tel" | "sms", phone: unknown): string | null => {
  const number = dialled(phone);
  return number && `${scheme}:${number}`;
};

export const callLink = (phone: unknown) => linkTo("tel", phone);
export const messageLink = (phone: unknown) => linkTo("sms", phone);

/** Opens an email to them; null for what isn't one address. */
export const emailLink = (email: unknown): string | null =>
  /^[^\s@?&]+@[^\s@?&]+$/.test(plainText(email)) ? `mailto:${plainText(email)}` : null;

/** The site's address, also when it was saved without https://; null for other words. */
export function siteLink(website: unknown): string | null {
  const text = plainText(website).trim();
  if (/^https?:\/\/\S+$/i.test(text)) return text;
  return /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(text) ? `https://${text}` : null;
}

/** The contacts that a record has, in the order they are shown. */
export const contactsOf = (record: Record<string, unknown>) =>
  [
    { icon: "phone", text: plainText(record.contact_phone), href: callLink(record.contact_phone) },
    { icon: "mail", text: plainText(record.contact_email), href: emailLink(record.contact_email) },
    { icon: "web", text: plainText(record.contact_website), href: siteLink(record.contact_website) },
  ].filter(({ text }) => text !== "");
