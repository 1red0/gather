"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import { api, listAll, type ApiRecord } from "@/lib/client/api";
import { t, tServer } from "@/lib/i18n";

import { EventInfo, hasEventDetails, type EventDetails } from "./EventInfo";
import { useToast } from "./Toast";

interface EventForm {
  event_date: string;
  event_time: string;
  venue_id: string;
}

const toForm = (event: EventDetails): EventForm => ({
  event_date: event.event_date ?? "",
  event_time: event.event_time ?? "",
  venue_id: event.venue_id == null ? "" : String(event.venue_id),
});

/**
 * The wedding's date, time and venue. The location (name, address, map link)
 * is the chosen venue's, edited on the Venues page. Guests see all of it on
 * their RSVP link.
 */
export function EventSettings() {
  const showToast = useToast();
  const [form, setForm] = useState<EventForm | null>(null);
  const [saved, setSaved] = useState<EventDetails | null>(null);
  const [venues, setVenues] = useState<ApiRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([api<EventDetails>("/api/v1/event"), listAll("/api/v1/venues")])
      .then(([loaded, loadedVenues]) => {
        setVenues(loadedVenues);
        setSaved(loaded);
        setForm(toForm(loaded));
      })
      .catch((loadError) => setError(tServer((loadError as Error).message) || t("Could not load the event details.")));
  }, []);

  const set = (field: keyof EventForm) => (value: string) => setForm((current) => (current ? { ...current, [field]: value } : current));

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!form) return;
    setSaving(true);
    setError(null);
    try {
      const stored = await api<EventDetails>("/api/v1/event", {
        method: "PUT",
        body: {
          event_date: form.event_date || null,
          event_time: form.event_time || null,
          venue_id: form.venue_id ? Number(form.venue_id) : null,
        },
      });
      setSaved(stored);
      setForm(toForm(stored));
      showToast(t("Event details saved."));
    } catch (saveError) {
      setError(tServer((saveError as Error).message) || t("Could not save these details."));
    } finally {
      setSaving(false);
    }
  }

  // What guests will see once saved, with the venue picked in the form.
  const venue = venues.find((item) => String(item.id) === form?.venue_id);
  const preview: EventDetails | null = form && {
    event_date: form.event_date || null,
    event_time: form.event_time || null,
    location_name: venue?.name ?? null,
    location_address: venue?.address ?? null,
    location_url: venue?.map_url ?? null,
  };
  const changed = Boolean(saved && form && JSON.stringify(toForm(saved)) !== JSON.stringify(form));

  return (
    <section className="page-content" aria-labelledby="event-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("SAVE THE DATE")}</p>
          <h1 id="event-title">{t("The event")}</h1>
          <p className="page-description">{t("When and where the wedding takes place. Guests see this on their RSVP link, before and after they answer.")}</p>
        </div>
      </div>

      {form === null ? (
        error ? <div className="report-error">{error}</div> : <div className="loading-state">{t("Gathering the details...")}</div>
      ) : (
        <div className="event-layout">
          <form className="insight-panel event-form" onSubmit={save}>
            <div className="form-grid">
              <label className="form-field">
                <span>{t("Date")}</span>
                <input type="date" value={form.event_date} onChange={(e) => set("event_date")(e.target.value)} />
              </label>
              <label className="form-field">
                <span>{t("Time")}</span>
                <input type="time" value={form.event_time} onChange={(e) => set("event_time")(e.target.value)} />
              </label>
              <label className="form-field is-wide">
                <span>{t("Venue")}</span>
                <select value={form.venue_id} onChange={(e) => set("venue_id")(e.target.value)}>
                  <option value="">{venues.length ? t("Choose a venue") : t("No venues yet")}</option>
                  {venues.map((item) => (
                    <option key={item.id} value={String(item.id)}>
                      {item.name}
                    </option>
                  ))}
                </select>
                <small className="field-hint">
                  {t("The address and map link come from the venue.")}{" "}
                  <Link href="/venues">{venues.length ? t("Edit them on the Venues page.") : t("Add a venue first.")}</Link>
                </small>
              </label>
            </div>
            {venue && !venue.address && !venue.map_url && (
              <p className="inline-notice">{t("This venue has no address or map link yet. Add them on the Venues page so guests can find it.")}</p>
            )}
            {venue && venue.address && !venue.map_url && (
              <p className="inline-notice">{t("This venue has no map link; guests get a map search for its address.")}</p>
            )}
            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="event-actions">
              <button className="button button-primary" type="submit" disabled={saving || !changed}>
                {saving ? t("Saving...") : t("Save changes")}
              </button>
            </div>
          </form>

          <aside className="insight-panel event-preview">
            <p className="eyebrow">{t("WHAT GUESTS SEE")}</p>
            {hasEventDetails(preview) ? <EventInfo event={preview} /> : <p className="panel-empty">{t("Nothing set yet. Guests only see the question.")}</p>}
            {changed && <p className="field-hint">{t("Not saved yet.")}</p>}
          </aside>
        </div>
      )}
    </section>
  );
}
