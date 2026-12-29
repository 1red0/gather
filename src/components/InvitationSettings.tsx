"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { api } from "@/lib/client/api";
import { undoChange } from "@/lib/client/undo";
import {
  INVITATION_DESIGNS,
  MAX_COUPLE_NAMES,
  MAX_INVITATION_MESSAGE,
  type InvitationDesign,
} from "@/lib/domain/enums";
import { t, tServer } from "@/lib/i18n";

import {
  GuestCountSwitch,
  INVITATION_NAMES,
  InvitationPicture,
  InvitationPreview,
  SAMPLE_NAMES,
  type GuestCount,
} from "./InvitationPreview";
import { SettingsRow } from "./SettingsRow";
import { useToast } from "./Toast";

/** What is saved (GET /api/v1/invitation). */
interface Saved {
  design: InvitationDesign | null;
  names: string | null;
  message: string | null;
  suggested_names: string | null;
  event_date: string | null;
}

const readSaved = () => api<Saved>("/api/v1/invitation");

/** What RSVP links open with: the couple's words, and a drawing picked from small pictures of all of them. */
export function InvitationSettings() {
  const showToast = useToast();
  const [saved, setSaved] = useState<Saved | null>(null);
  const [names, setNames] = useState("");
  const [message, setMessage] = useState("");
  const [count, setCount] = useState<GuestCount>(1);
  const [shown, setShown] = useState<InvitationDesign | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const namesField = useRef<HTMLInputElement>(null);

  const show = useCallback((loaded: Saved) => {
    setSaved(loaded);
    setNames(loaded.names ?? loaded.suggested_names ?? "");
    setMessage(loaded.message ?? "");
  }, []);

  useEffect(() => {
    readSaved()
      .then(show)
      .catch((failure) => showToast(tServer((failure as Error).message), true));
  }, [show, showToast]);

  if (!saved) return null;
  const { design, event_date: date } = saved;
  const words = { names: names.trim() || null, message: message.trim() || null };
  const changedWords = design !== null && (words.names !== saved.names || words.message !== saved.message);

  async function save(picked: InvitationDesign | null) {
    if (picked && !words.names) {
      setShown(null);
      setError(t("Write your names, as they should stand on the invitation."));
      namesField.current?.focus();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const { change_id: changeId, ...stored } = await api<
        Pick<Saved, "design" | "names" | "message"> & { change_id: number | null }
      >("/api/v1/invitation", { method: "PUT", body: { design: picked, ...words } });
      setSaved((current) => current && { ...current, ...stored });
      setShown(null);
      if (changeId !== null)
        showToast(t("Invitation changed."), false, { label: t("Undo"), onClick: () => undo(changeId) });
    } catch (failure) {
      showToast(tServer((failure as Error).message), true);
    } finally {
      setSaving(false);
    }
  }

  async function undo(changeId: number) {
    try {
      await undoChange(changeId);
      show(await readSaved());
      showToast(t("Change undone."));
    } catch (failure) {
      showToast(tServer((failure as Error).message), true);
    }
  }

  const isUsed = design === shown && !changedWords;
  const card = { names: words.names ?? SAMPLE_NAMES, message: words.message, date };
  return (
    <SettingsRow
      id="invitation"
      title={t("Your guests' invitation")}
      hint={t("What a guest sees when they open their link, before they answer. Tap one to watch it.")}
    >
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
            onChange={(event) => setNames(event.target.value)}
          />
        </label>
        <label className="form-field">
          <span>{t("A few words for your guests (optional)")}</span>
          <textarea
            name="message"
            rows={2}
            maxLength={MAX_INVITATION_MESSAGE}
            placeholder={t("We're getting married and we'd love to have you with us.")}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
          />
        </label>
        {changedWords && (
          <button className="button button-primary" type="submit" disabled={saving} aria-busy={saving}>
            {t("Save the words")}
          </button>
        )}
        {!date && <small className="field-hint">{t("The date appears once you fill it in on the Event page.")}</small>}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </form>
      <GuestCountSwitch count={count} onPick={setCount} />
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
              <InvitationPicture card={{ design: option, ...card }} count={count} />
              {t(INVITATION_NAMES[option])}
            </button>
          </li>
        ))}
      </ul>
      {shown && (
        <InvitationPreview
          card={{ design: shown, ...card }}
          count={count}
          onCount={setCount}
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
      )}
    </SettingsRow>
  );
}
