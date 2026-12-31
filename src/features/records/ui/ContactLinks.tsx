/** How to reach a venue, a vendor or a guest: tapping a contact calls, writes or opens it. */
import type { ReactNode } from "react";

import type { ApiRecord } from "@/shared/client/api";
import { plainText } from "@/shared/client/format";
import { t } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";

import { callLink, contactsOf, messageLink } from "../model/contact-links";

/** An address too long for its column breaks before the @, not in its last letters. */
function ContactText({ text }: { text: string }) {
  const at = text.lastIndexOf("@");
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <wbr />
      {text.slice(at)}
    </>
  );
}

/** One contact; plain text when it can't be a link. */
function Contact({ icon, text, href }: ReturnType<typeof contactsOf>[number]) {
  const isSite = icon === "web";
  return (
    <span>
      <NavIcon name={icon} />
      {href ? (
        <a href={href} {...(isSite && { target: "_blank", rel: "noopener noreferrer" })}>
          <ContactText text={text} />
        </a>
      ) : (
        <span>{text}</span>
      )}
    </span>
  );
}

/** A record's phone, email and site, under the name of who they belong to; `otherwise` when there are none. */
export function ContactList({ record, otherwise = null }: { record: ApiRecord; otherwise?: ReactNode }) {
  const contacts = contactsOf(record);
  const name = plainText(record.vendor_name);
  if (!name && contacts.length === 0) return otherwise;
  return (
    <div className="contact-list">
      {name && <strong>{name}</strong>}
      {contacts.map((contact) => (
        <Contact key={contact.icon} {...contact} />
      ))}
    </div>
  );
}

/** "Call" and "Write a message" for a number; nothing while it isn't one. */
export function PhoneActions({ phone }: { phone: unknown }) {
  const [call, message] = [callLink(phone), messageLink(phone)];
  if (!call || !message) return null;
  return (
    <span className="phone-actions">
      <a className="button button-secondary" href={call}>
        <NavIcon name="phone" />
        {t("Call")}
      </a>
      <a className="button button-secondary" href={message}>
        <NavIcon name="mail" />
        {t("Write a message")}
      </a>
    </span>
  );
}

/** A guest's number in the list, which calls them. */
export function GuestPhone({ phone }: { phone: unknown }) {
  const href = callLink(phone);
  if (!href) return null;
  return (
    <a className="guest-phone" href={href} aria-label={t("Call {phone}", { phone: plainText(phone) })}>
      <NavIcon name="phone" />
      {plainText(phone)}
    </a>
  );
}
