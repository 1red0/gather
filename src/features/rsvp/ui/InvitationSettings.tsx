"use client";

import { useState } from "react";

import { INVITATION_DESIGNS, MAX_COUPLE_NAMES, MAX_INVITATION_MESSAGE } from "@/shared/domain/enums";
import { useUnsavedWarning } from "@/shared/hooks/useUnsavedWarning";
import { t, tn } from "@/shared/i18n";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { SettingsRow } from "@/shared/ui/SettingsRow";

import { useInvitation } from "../hooks/useInvitation";
import {
  GuestCountSwitch,
  INVITATION_NAMES,
  InvitationPicture,
  InvitationPreview,
  SAMPLE_NAMES,
  type GuestCount,
} from "./InvitationPreview";
import { QuestionsPhone } from "./QuestionsPhone";

type Invitation = ReturnType<typeof useInvitation>;

/** What stands on the invitation, whichever drawing it has. */
const cardOf = ({ words, date }: Invitation) => ({ names: words.names ?? SAMPLE_NAMES, message: words.message, date });

/** How much more fits, once little does: past the limit the browser cuts off what is typed or pasted. */
function RoomLeft({ text, max }: { text: string; max: number }) {
  const left = max - text.length;
  if (left > max / 4) return null;
  return (
    <small className="field-hint" role="status">
      {left > 0
        ? tn(left, "{n} letter left", "{n} letters left")
        : t("No more fits: the most is {max} letters. Check how it ends.", { max })}
    </small>
  );
}

/** The couple's names and their words for the guests. */
function WordsForm({
  invitation: { design, date, names, message, changedWords, type, error, saving, save, namesField },
}: {
  invitation: Invitation;
}) {
  return (
    <form
      className="settings-form"
      onSubmit={(event) => {
        event.preventDefault();
        void save(design);
      }}
    >
      <label className="form-field">
        <span>{t("Your names")}</span>
        <input
          ref={namesField}
          type="text"
          name="names"
          autoComplete="off"
          maxLength={MAX_COUPLE_NAMES}
          placeholder={SAMPLE_NAMES}
          value={names}
          aria-invalid={error ? true : undefined}
          onChange={(event) => type({ names: event.target.value })}
        />
        <RoomLeft text={names} max={MAX_COUPLE_NAMES} />
      </label>
      <label className="form-field">
        <span>{t("A few words for your guests (optional)")}</span>
        <textarea
          name="message"
          rows={2}
          maxLength={MAX_INVITATION_MESSAGE}
          placeholder={t("We're getting married and we'd love to have you with us.")}
          value={message}
          onChange={(event) => type({ message: event.target.value })}
        />
        <RoomLeft text={message} max={MAX_INVITATION_MESSAGE} />
      </label>
      {changedWords && (
        <button className="button button-primary" type="submit" disabled={saving} aria-busy={saving}>
          {t("Save the words")}
        </button>
      )}
      {!date && <small className="field-hint">{t("The date appears once you fill it in on the Event page.")}</small>}
      <ErrorMessage error={error} />
    </form>
  );
}

/** Small pictures of all the drawings, with no invitation as the first choice. */
function InvitationPicker({ invitation, count }: { invitation: Invitation; count: GuestCount }) {
  const { design, saving, save, setShown } = invitation;
  return (
    <ul className="invitation-picker">
      <li>
        <button
          type="button"
          aria-pressed={design === null}
          disabled={saving}
          onClick={() => design !== null && save(null)}
        >
          <span className="invitation-picture is-none">{t("Straight to the answer form")}</span>
          {t("No invitation")}
        </button>
      </li>
      {INVITATION_DESIGNS.map((option) => (
        <li key={option}>
          <button type="button" aria-pressed={design === option} onClick={() => setShown(option)}>
            <InvitationPicture card={{ design: option, ...cardOf(invitation) }} count={count} />
            {t(INVITATION_NAMES[option])}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The drawing that was tapped, playing, with the button that picks it. */
function PickedPreview({
  invitation,
  count,
  onCount,
}: {
  invitation: Invitation;
  count: GuestCount;
  onCount: (count: GuestCount) => void;
}) {
  const { design, shown, setShown, changedWords, saving, save } = invitation;
  if (!shown) return null;
  const isUsed = design === shown && !changedWords;
  return (
    <InvitationPreview
      card={{ design: shown, ...cardOf(invitation) }}
      count={count}
      onCount={onCount}
      onClose={() => setShown(null)}
    >
      <button
        className="button button-primary"
        type="button"
        disabled={isUsed || saving}
        aria-busy={saving}
        onClick={() => save(shown)}
      >
        {isUsed ? t("Your invitation now") : t("Use this invitation")}
      </button>
    </InvitationPreview>
  );
}

/** What RSVP links open with: the couple's words, and a drawing picked from small pictures of all of them. */
export function InvitationSettings() {
  const invitation = useInvitation();
  const [count, setCount] = useState<GuestCount>(1);
  useUnsavedWarning(invitation.hasUnsavedTyping);
  if (!invitation.isLoaded) return null;
  return (
    <>
      <SettingsRow
        id="invitation"
        title={t("Your guests' invitation")}
        hint={t("What a guest sees when they open their link, before they answer. Tap one to watch it.")}
      >
        <WordsForm invitation={invitation} />
        <GuestCountSwitch count={count} onPick={setCount} />
        <InvitationPicker invitation={invitation} count={count} />
        <PickedPreview invitation={invitation} count={count} onCount={setCount} />
      </SettingsRow>
      {/* Undo puts another phone there: the field starts from it. */}
      <QuestionsPhone key={invitation.phone} phone={invitation.phone} onSaved={invitation.showPhone} />
    </>
  );
}
