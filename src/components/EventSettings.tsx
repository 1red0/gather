"use client";

import { useEffect, useState, type FormEvent } from "react";

import { api } from "@/lib/client/api";
import { t, tServer } from "@/lib/i18n";

import { EMPTY_EVENT, EventInfo, hasEventDetails, mapLink, type EventDetails } from "./EventInfo";
import { useToast } from "./Toast";

type Field = keyof EventDetails;

/** The wedding's date, time and place; guests see them on their RSVP link. */
export function EventSettings() {
  const showToast = useToast();
  const [values, setValues] = useState<EventDetails | null>(null);
  const [saved, setSaved] = useState<EventDetails>(EMPTY_EVENT);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api<EventDetails>("/api/v1/event")
      .then((loaded) => {
        setValues(loaded);
        setSaved(loaded);
      })
      .catch((loadError) => setError(tServer((loadError as Error).message) || t("Could not load the event details.")));
  }, []);

  const set = (field: Field) => (value: string) => setValues((current) => ({ ...(current ?? EMPTY_EVENT), [field]: value || null }));

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!values) return;
    setSaving(true);
    setError(null);
    try {
      const stored = await api<EventDetails>("/api/v1/event", { method: "PUT", body: values });
      setValues(stored);
      setSaved(stored);
      showToast(t("Event details saved."));
    } catch (saveError) {
      setError(tServer((saveError as Error).message) || t("Could not save these details."));
    } finally {
      setSaving(false);
    }
  }

  const map = values ? mapLink(values) : null;

  return (
    <section className="page-content" aria-labelledby="event-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("SAVE THE DATE")}</p>
          <h1 id="event-title">{t("The event")}</h1>
          <p className="page-description">{t("When and where the wedding takes place. Guests see this on their RSVP link, before and after they answer.")}</p>
        </div>
      </div>

      {values === null ? (
        error ? <div className="report-error">{error}</div> : <div className="loading-state">{t("Gathering the details...")}</div>
      ) : (
        <div className="event-layout">
          <form className="insight-panel event-form" onSubmit={save}>
            <div className="form-grid">
              <label className="form-field">
                <span>{t("Date")}</span>
                <input type="date" value={values.event_date ?? ""} onChange={(e) => set("event_date")(e.target.value)} />
              </label>
              <label className="form-field">
                <span>{t("Time")}</span>
                <input type="time" value={values.event_time ?? ""} onChange={(e) => set("event_time")(e.target.value)} />
              </label>
              <label className="form-field is-wide">
                <span>{t("Location name")}</span>
                <input
                  value={values.location_name ?? ""}
                  maxLength={200}
                  placeholder={t("e.g. Restaurant Grand Ballroom")}
                  onChange={(e) => set("location_name")(e.target.value)}
                />
              </label>
              <label className="form-field is-wide">
                <span>{t("Address")}</span>
                <textarea rows={2} maxLength={500} value={values.location_address ?? ""} onChange={(e) => set("location_address")(e.target.value)} />
              </label>
              <label className="form-field is-wide">
                <span>{t("Map link")}</span>
                <input
                  type="url"
                  inputMode="url"
                  placeholder="https://maps.app.goo.gl/…"
                  value={values.location_url ?? ""}
                  onChange={(e) => set("location_url")(e.target.value.trim())}
                />
                <small className="field-hint">
                  {t("Paste the share link from Google Maps or Waze. Left empty, guests get a map search for the address.")}
                </small>
              </label>
            </div>
            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="event-actions">
              {map && (
                <a className="button button-quiet" href={map} target="_blank" rel="noopener noreferrer">
                  {t("Test the map link")} ↗
                </a>
              )}
              <button className="button button-primary" type="submit" disabled={saving}>
                {saving ? t("Saving...") : t("Save changes")}
              </button>
            </div>
          </form>

          <aside className="insight-panel event-preview">
            <p className="eyebrow">{t("WHAT GUESTS SEE")}</p>
            {hasEventDetails(saved) ? <EventInfo event={saved} /> : <p className="panel-empty">{t("Nothing set yet. Guests only see the question.")}</p>}
          </aside>
        </div>
      )}
    </section>
  );
}
