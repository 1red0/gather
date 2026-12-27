"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { api } from "@/lib/client/api";
import { undoChange } from "@/lib/client/undo";
import { INVITATION_DESIGNS, MAX_COUPLE_NAMES, MAX_INVITATION_MESSAGE, type InvitationDesign } from "@/lib/domain/enums";
import { t, tServer } from "@/lib/i18n";

import { EMPTY_EVENT } from "./EventInfo";
import type { InvitationCard } from "./Invitation";
import type { Invitation as RsvpInvitation } from "./RsvpForm";
import { useToast } from "./Toast";
import { useModalDialog } from "./useModalDialog";

const RsvpForm = dynamic(() => import("./RsvpForm").then((module) => module.RsvpForm), { ssr: false });
const Invitation = dynamic(() => import("./Invitation").then((module) => module.Invitation), { ssr: false });

/** What is saved (GET /api/v1/invitation). */
interface Saved {
  design: InvitationDesign | null;
  names: string | null;
  message: string | null;
  suggested_names: string | null;
  event_date: string | null;
}

const readSaved = () => api<Saved>("/api/v1/invitation");

const NAMES: Record<InvitationDesign, string> = {
  "cats-heart": "Cats in a heart",
  "cats-vine": "Cats and vines",
  "cats-paws": "Cat paws",
  "cats-postcard": "Cats on a postcard",
  wreath: "Heart wreath",
  vines: "Climbing vines",
  meadow: "Meadow",
  "flower-heart": "Flower heart",
  hearts: "Falling hearts",
  envelope: "Sealed envelope",
  "flower-postcard": "Postcard with a wreath",
};

/** Made-up guests, to see it as one person and as two people get it. */
const SAMPLE_GUESTS = { 1: ["Maria Popescu"], 2: ["Maria Popescu", "Mihai Popescu"] } as const;
type GuestCount = keyof typeof SAMPLE_GUESTS;
/** Shown until the couple writes their own. */
const SAMPLE_NAMES = "Ana & Mihai";

function GuestCountSwitch({ count, onPick }: { count: GuestCount; onPick: (count: GuestCount) => void }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={t("See it as sent to")}>
      {([1, 2] as const).map((option) => (
        <button key={option} type="button" role="radio" aria-checked={count === option} onClick={() => onPick(option)}>
          {option === 1 ? t("One guest") : t("Two guests")}
        </button>
      ))}
    </div>
  );
}

/** What a link would answer with, for the preview. */
const sampleOf = (card: InvitationCard, date: string | null, count: GuestCount): RsvpInvitation => ({
  guests: SAMPLE_GUESTS[count].map((name, index) => ({ id: index + 1, name, menu_type: "standard", rsvp_status: "pending", always_attending: false })),
  responded_at: null,
  answered: false,
  change_deadline: null,
  can_change: true,
  palette: "green",
  card,
  event: { ...EMPTY_EVENT, event_date: date },
  plus_one_allowed: true,
});

/** The whole invitation and the form after it, playing as a guest sees it. */
function Preview({ design, names, message, date, count, isUsed, saving, onCount, onUse, onClose }: {
  design: InvitationDesign;
  names: string;
  message: string | null;
  date: string | null;
  count: GuestCount;
  isUsed: boolean;
  saving: boolean;
  onCount: (count: GuestCount) => void;
  onUse: () => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { close, dialogProps } = useModalDialog(dialogRef);
  // Each press starts it over, from the invitation or at the form.
  const [start, setStart] = useState({ plays: 0, atForm: false });
  const begin = (atForm: boolean) => setStart(({ plays }) => ({ plays: plays + 1, atForm }));
  const sample = useMemo(() => sampleOf({ design, names, message }, date, count), [design, names, message, date, count]);
  return (
    <dialog ref={dialogRef} className="invitation-preview" aria-label={t(NAMES[design])} onClose={onClose} {...dialogProps}>
      <div className="invitation-preview-page">
        <div className="rsvp-page"><RsvpForm key={`${count}-${start.plays}`} sample={sample} atForm={start.atForm} /></div>
      </div>
      <div className="invitation-preview-bar">
        <GuestCountSwitch count={count} onPick={onCount} />
        <button className="button button-quiet" type="button" onClick={() => begin(false)}>{t("Play again")}</button>
        <button className="button button-quiet" type="button" onClick={() => begin(true)}>{t("See the form")}</button>
        <button className="button button-secondary" type="button" onClick={close}>{t("Close")}</button>
        <button className="button button-primary" type="button" disabled={isUsed || saving} aria-busy={saving} onClick={onUse}>
          {isUsed ? t("Your invitation now") : t("Use this invitation")}
        </button>
      </div>
    </dialog>
  );
}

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
    readSaved().then(show).catch((failure) => showToast(tServer((failure as Error).message), true));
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
      const { change_id: changeId, ...stored } = await api<Pick<Saved, "design" | "names" | "message"> & { change_id: number | null }>("/api/v1/invitation", { method: "PUT", body: { design: picked, ...words } });
      setSaved((current) => current && { ...current, ...stored });
      setShown(null);
      if (changeId !== null) showToast(t("Invitation changed."), false, { label: t("Undo"), onClick: () => undo(changeId) });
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

  const card = { names: words.names ?? SAMPLE_NAMES, message: words.message, date };
  return (
    <section className="insight-panel settings-panel invitation-panel" aria-labelledby="invitation-title">
      <div className="panel-heading">
        <h2 id="invitation-title">{t("Your guests' invitation")}</h2>
      </div>
      <p className="page-description">{t("What a guest sees when they open their link, before they answer. Tap one to watch it.")}</p>
      <form
        className="member-form"
        onSubmit={(event) => {
          event.preventDefault();
          void save(design);
        }}
      >
        <label className="form-field">
          <span>{t("Your names")}</span>
          <input ref={namesField} type="text" name="names" autoComplete="off" maxLength={MAX_COUPLE_NAMES} placeholder={SAMPLE_NAMES} value={names} aria-invalid={error ? true : undefined} onChange={(event) => setNames(event.target.value)} />
        </label>
        <label className="form-field">
          <span>{t("A few words for your guests (optional)")}</span>
          <textarea name="message" rows={2} maxLength={MAX_INVITATION_MESSAGE} placeholder={t("We're getting married and we'd love to have you with us.")} value={message} onChange={(event) => setMessage(event.target.value)} />
        </label>
        {!date && <small className="field-hint">{t("The date appears once you fill it in on the Event page.")}</small>}
        {error && <p className="form-error" role="alert">{error}</p>}
        {changedWords && <button className="button button-primary" type="submit" disabled={saving} aria-busy={saving}>{t("Save the words")}</button>}
      </form>
      <GuestCountSwitch count={count} onPick={setCount} />
      <ul className="invitation-picker">
        <li>
          <button type="button" aria-pressed={design === null} disabled={saving} onClick={() => design !== null && save(null)}>
            <span className="invitation-picture is-none">{t("Straight to the answer form")}</span>
            {t("No invitation")}
          </button>
        </li>
        {INVITATION_DESIGNS.map((option) => (
          <li key={option}>
            <button type="button" aria-pressed={design === option} onClick={() => setShown(option)}>
              <span className="invitation-picture" aria-hidden="true"><Invitation still card={{ design: option, ...card, guests: [...SAMPLE_GUESTS[count]] }} /></span>
              {t(NAMES[option])}
            </button>
          </li>
        ))}
      </ul>
      {shown && (
        <Preview design={shown} {...card} count={count} isUsed={design === shown && !changedWords} saving={saving} onCount={setCount} onUse={() => save(shown)} onClose={() => setShown(null)} />
      )}
    </section>
  );
}
