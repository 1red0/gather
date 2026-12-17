"use client";

import { useParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { t, tServer } from "@/lib/i18n";

import { EventInfo, hasEventDetails, type EventDetails } from "./EventInfo";
import { LanguageSwitch } from "./Language";

interface InvitedGuest {
  id: number;
  name: string;
  menu_type: "standard" | "vegetarian";
  rsvp_status: "yes" | "no" | "pending";
  always_attending: boolean;
}

interface Invitation {
  guests: InvitedGuest[];
  responded_at: number | null;
  event?: EventDetails;
}

async function request(token: string, body?: unknown): Promise<Invitation> {
  const response = await fetch(`/api/rsvp/${encodeURIComponent(token)}`, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.detail ? tServer(data.detail) : t("Something went wrong. Please try again."));
  return data as Invitation;
}

/** The page a guest opens from their private link to answer the invitation. */
export function RsvpForm() {
  const token = String(useParams<{ token: string }>().token ?? "");
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<"yes" | "no" | "">("");
  const [menus, setMenus] = useState<Record<number, string>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    request(token)
      .then((loaded) => {
        setInvitation(loaded);
        const current = loaded.guests[0]?.rsvp_status;
        if (loaded.responded_at && (current === "yes" || current === "no")) setStatus(current);
        setMenus(Object.fromEntries(loaded.guests.map((guest) => [guest.id, guest.menu_type])));
      })
      .catch((loadError) => setError((loadError as Error).message));
  }, [token]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    // The couple and godparents always attend; they only choose menus.
    const answer = invitation?.guests.some((guest) => guest.always_attending) ? "yes" : status;
    if (!answer) return;
    setSaving(true);
    setError(null);
    try {
      setInvitation(await request(token, { status: answer, menus }));
      setStatus(answer);
      setSaved(true);
    } catch (saveError) {
      setError((saveError as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (!invitation) {
    return (
      <div className="rsvp-card">
        <LanguageSwitch className="card-lang" />
        <p className="eyebrow">{t("YOU'RE INVITED")}</p>
        {error ? <p className="form-error">{error}</p> : <p className="page-description">{t("Opening your invitation…")}</p>}
      </div>
    );
  }

  // Full names: the list may hold "Surname Given" or "Given Surname".
  const names = invitation.guests.map((guest) => guest.name).join(" & ");
  const fixed = invitation.guests.some((guest) => guest.always_attending);

  if (saved) {
    return (
      <div className="rsvp-card rsvp-done">
        <LanguageSwitch className="card-lang" />
        <span className="rsvp-check" aria-hidden="true">✓</span>
        <h1>{t("Thank you, {names}!", { names })}</h1>
        <p className="page-description">
          {status === "yes" ? t("We can't wait to celebrate with you.") : t("We'll miss you. Thank you for letting us know.")}
        </p>
        {hasEventDetails(invitation.event) && <EventInfo event={invitation.event} />}
        <button className="button button-quiet" type="button" onClick={() => setSaved(false)}>
          {t("Change my answer")}
        </button>
      </div>
    );
  }

  return (
    <form className="rsvp-card" onSubmit={submit}>
      <LanguageSwitch className="card-lang" />
      <p className="eyebrow">{t("YOU'RE INVITED")}</p>
      <h1>{t("Dear {names},", { names })}</h1>
      <p className="page-description">
        {invitation.responded_at ? t("You have already answered; you can change it here.") : t("Will you celebrate with us?")}
      </p>
      {hasEventDetails(invitation.event) && <EventInfo event={invitation.event} />}

      {!fixed && (
        <fieldset className="rsvp-choice">
          <legend className="visually-hidden">{t("Your answer")}</legend>
          <label className={status === "yes" ? "is-checked" : undefined}>
            <input type="radio" name="status" value="yes" checked={status === "yes"} onChange={() => setStatus("yes")} required />
            <span>{invitation.guests.length > 1 ? t("Yes, we'll be there") : t("Yes, I'll be there")}</span>
          </label>
          <label className={status === "no" ? "is-checked" : undefined}>
            <input type="radio" name="status" value="no" checked={status === "no"} onChange={() => setStatus("no")} />
            <span>{invitation.guests.length > 1 ? t("Sorry, we can't make it") : t("Sorry, I can't make it")}</span>
          </label>
        </fieldset>
      )}

      {(status === "yes" || fixed) && (
        <fieldset className="rsvp-menus">
          <legend>{t("Menu")}</legend>
          {invitation.guests.map((guest) => (
            <label key={guest.id} className="form-field">
              <span>{guest.name}</span>
              <select value={menus[guest.id]} onChange={(event) => setMenus((current) => ({ ...current, [guest.id]: event.target.value }))}>
                <option value="standard">{t("Standard")}</option>
                <option value="vegetarian">{t("Vegetarian")}</option>
              </select>
            </label>
          ))}
        </fieldset>
      )}

      {error && <p className="form-error" role="alert">{error}</p>}
      <button
        className="button button-primary rsvp-submit"
        type="submit"
        disabled={saving || (!status && !fixed)}
      >
        {saving ? t("Sending...") : t("Send my answer")}
      </button>
    </form>
  );
}
