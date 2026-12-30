/** A guest's columns in the guest list. */
import { choiceLabel, choices } from "@/features/records/model/choices";
import { isSpecialGuest } from "../model/pairs";
import { describeChildMenus } from "@/features/seating/model/seating";
import type { Guest, ShownGuest } from "@/shared/domain/records";
import { t, tn } from "@/shared/i18n";

import { Options } from "@/shared/ui/Options";
import { NavIcon } from "@/shared/ui/Icons";

/** Children coming, and whether this plus-one was named on their guest's RSVP link. */
function GuestExtras({ guest }: { guest: Guest }) {
  const children = guest.children_count;
  const tags: Array<[string, string]> = [];
  if (children > 0)
    tags.push(["tag-children", `${tn(children, "+{n} child", "+{n} children")} · ${describeChildMenus(guest)}`]);
  if (guest.added_by_rsvp) tags.push(["", t("Named on the RSVP link")]);
  if (!tags.length) return null;
  return (
    <span className="guest-extras">
      {tags.map(([className, label]) => (
        <span key={label} className={`tag ${className}`.trim()}>
          {label}
        </span>
      ))}
    </span>
  );
}

/** The message a guest left with their RSVP answer, for the couple to read. */
function GuestMessage({ message }: { message: unknown }) {
  if (typeof message !== "string" || !message) return null;
  return (
    <span className="guest-message" title={message}>
      <span className="visually-hidden">{t("Their message")}: </span>
      <span aria-hidden="true">“</span>
      {message}
      <span aria-hidden="true">”</span>
    </span>
  );
}

/** The guest, who they come with, and what came with their RSVP answer. */
export function GuestName({ guest }: { guest: ShownGuest }) {
  return (
    <>
      <span className="guest-name">
        <NavIcon name="person" />
        {guest.name}
      </span>
      {guest.partner_label && <span className="guest-partner">{guest.partner_label}</span>}
      <GuestExtras guest={guest} />
      <GuestMessage message={guest.rsvp_message} />
    </>
  );
}

export function RsvpSelector({
  guest,
  saving,
  readOnly,
  onChange,
}: {
  guest: Guest;
  /** Not disabled meanwhile: that would take the focus off it. */
  saving: boolean;
  readOnly: boolean;
  onChange: (status: string) => void;
}) {
  if (readOnly && !isSpecialGuest(guest.guest_type)) {
    return (
      <span className={`rsvp-select rsvp-${guest.rsvp_status} is-static`}>
        {choiceLabel("rsvp_status", guest.rsvp_status)}
      </span>
    );
  }
  if (isSpecialGuest(guest.guest_type)) {
    return (
      <span
        className="status-pill"
        aria-label={t("{role}: RSVP is always yes", { role: choiceLabel("guest_type", guest.guest_type) })}
      >
        {t("Yes")}
      </span>
    );
  }
  return (
    <label className="rsvp-cell">
      <span className="visually-hidden">{t("RSVP for {name}", { name: guest.name })}</span>
      <select
        className={`rsvp-select rsvp-${guest.rsvp_status}`}
        value={guest.rsvp_status}
        aria-busy={saving}
        onChange={(event) => onChange(event.target.value)}
        aria-label={t("RSVP for {name}", { name: guest.name })}
      >
        <Options choices={choices("rsvp_status")} />
      </select>
    </label>
  );
}
