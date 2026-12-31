"use client";

/** A guest's columns in the guest list. */
import { useId } from "react";

import { choiceLabel, choices } from "@/features/records/model/choices";
import { useAnswerDraft } from "../hooks/useAnswerDraft";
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
      {guest.diet && (
        <span className="guest-diet">
          {t("Allergies or diet")}: {guest.diet}
        </span>
      )}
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
        {t("Coming")}
      </span>
    );
  }
  return <AnswerSelect guest={guest} saving={saving} onChange={onChange} />;
}

/** While it saves, the field isn't disabled: that would take the focus out of the list. */
function AnswerSelect({
  guest,
  saving,
  onChange,
}: {
  guest: Guest;
  saving: boolean;
  onChange: (status: string) => void;
}) {
  const hintId = useId();
  const { value, isDraft, fieldProps } = useAnswerDraft(guest.rsvp_status, saving, onChange);
  return (
    <div className="rsvp-cell">
      <select
        className={`rsvp-select rsvp-${value}`}
        value={value}
        aria-busy={saving}
        aria-label={t("RSVP for {name}", { name: guest.name })}
        aria-describedby={isDraft ? hintId : undefined}
        {...fieldProps}
      >
        <Options choices={choices("rsvp_status")} />
      </select>
      {isDraft && (
        <small className="field-hint" id={hintId} role="status">
          {t("Not saved yet: Enter saves it, Esc takes it back.")}
        </small>
      )}
    </div>
  );
}
