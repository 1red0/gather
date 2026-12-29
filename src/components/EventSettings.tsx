"use client";

import type { Guest, Venue, VenueChoice } from "@/lib/domain/records";
import { useEffect, useState, type FormEvent } from "react";

import { api, listAll } from "@/lib/client/api";
import { t, tServer } from "@/lib/i18n";

import { CeremonyGuests } from "./CeremonyGuests";
import { InvitationPlaces, PlaceIcon, type EventDetails, type InvitationPlace } from "./EventInfo";
import { useCanEdit } from "./PlannerContext";
import { PlannerLink } from "./PlannerLink";
import { useToast } from "./Toast";
import { Loading } from "./Loading";
import { PageTitle } from "./PageTitle";

interface Ceremony {
  venue_id: number | null;
  date: string | null;
  time: string | null;
}

/** The event as the planner's API returns it. */
interface PlannerEvent extends EventDetails {
  venue_id: number | null;
  church: Ceremony;
  city_hall: Ceremony;
}

type Slot = "restaurant" | "church" | "city_hall";
interface SlotForm {
  date: string;
  time: string;
  venue_id: string;
}
type EventForm = Record<Slot, SlotForm>;

const text = (value: string | number | null | undefined) => (value == null ? "" : String(value));

const toForm = (event: PlannerEvent): EventForm => ({
  restaurant: { date: text(event.event_date), time: text(event.event_time), venue_id: text(event.venue_id) },
  church: { date: text(event.church?.date), time: text(event.church?.time), venue_id: text(event.church?.venue_id) },
  city_hall: {
    date: text(event.city_hall?.date),
    time: text(event.city_hall?.time),
    venue_id: text(event.city_hall?.venue_id),
  },
});

const orNull = (value: string) => value || null;
const idOrNull = (value: string) => (value ? Number(value) : null);

function toPayload(form: EventForm) {
  return {
    event_date: orNull(form.restaurant.date),
    event_time: orNull(form.restaurant.time),
    venue_id: idOrNull(form.restaurant.venue_id),
    church_date: orNull(form.church.date),
    church_time: orNull(form.church.time),
    church_venue_id: idOrNull(form.church.venue_id),
    city_hall_date: orNull(form.city_hall.date),
    city_hall_time: orNull(form.city_hall.time),
    city_hall_venue_id: idOrNull(form.city_hall.venue_id),
  };
}

const SLOTS: Array<{ slot: Slot; title: string; who: string; choose: string; none: string }> = [
  {
    slot: "restaurant",
    title: "Party · Restaurant",
    who: "Everyone on the guest list.",
    choose: "Choose a restaurant",
    none: "No restaurant yet",
  },
  {
    slot: "church",
    title: "Religious ceremony · Church",
    who: "Only the guests ticked below.",
    choose: "Choose a church",
    none: "No church yet",
  },
  {
    slot: "city_hall",
    title: "Civil ceremony · City Hall",
    who: "Only the guests ticked below.",
    choose: "Choose a City Hall",
    none: "No City Hall yet",
  },
];

const typeOf = (venue: VenueChoice) => venue.venue_type ?? "restaurant";

/**
 * The wedding's places: the restaurant (everyone) and the church and City
 * Hall ceremonies (only some guests), each with its date, time and venue.
 * Addresses and map links come from the venues. Below, the planner ticks
 * who comes to each ceremony. Guests see all of it on their RSVP link.
 */
export function EventSettings() {
  const showToast = useToast();
  const canEdit = useCanEdit();
  const [form, setForm] = useState<EventForm | null>(null);
  const [saved, setSaved] = useState<PlannerEvent | null>(null);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [guests, setGuests] = useState<Guest[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([api<PlannerEvent>("/api/v1/event"), listAll("venues"), listAll("guests")])
      .then(([loaded, loadedVenues, loadedGuests]) => {
        setVenues(loadedVenues);
        setGuests(loadedGuests);
        setSaved(loaded);
        setForm(toForm(loaded));
      })
      .catch((loadError) => setError(tServer((loadError as Error).message) || t("Could not load the event details.")));
  }, []);

  const set = (slot: Slot, field: keyof SlotForm) => (value: string) =>
    setForm((current) => (current ? { ...current, [slot]: { ...current[slot], [field]: value } } : current));

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!form) return;
    setSaving(true);
    setError(null);
    try {
      const stored = await api<PlannerEvent>("/api/v1/event", { method: "PUT", body: toPayload(form) });
      setSaved(stored);
      setForm(toForm(stored));
      showToast(t("Event details saved."));
    } catch (saveError) {
      setError(tServer((saveError as Error).message) || t("Could not save these details."));
    } finally {
      setSaving(false);
    }
  }

  // Take the saved guests as the server returns them: unticked guests lose
  // their answer for that ceremony, so no stale "Confirmed" stays behind.
  function guestsSaved(column: "attends_church" | "attends_city_hall", attending: Guest[]) {
    const answer = column === "attends_church" ? "church_answer" : "city_hall_answer";
    const saved = new Map(attending.map((guest) => [guest.id, guest]));
    setGuests((current) =>
      current.map((guest) => saved.get(guest.id) ?? { ...guest, [column]: false, [answer]: null }),
    );
  }

  const venueOf = (slot: Slot) => venues.find((item) => String(item.id) === form?.[slot].venue_id);
  // What a guest invited to everything will see once saved.
  const preview: InvitationPlace[] = form
    ? (["city_hall", "church", "restaurant"] as const)
        .filter((slot) => slot === "restaurant" || form[slot].venue_id || form[slot].date || form[slot].time)
        .map((slot) => {
          const venue = venueOf(slot);
          return {
            kind: slot,
            date: form[slot].date || form.restaurant.date || null,
            time: form[slot].time || null,
            location_name: venue?.name ?? null,
            location_address: venue?.address ?? null,
            location_url: venue?.map_url ?? null,
          };
        })
    : [];
  const changed = Boolean(saved && form && JSON.stringify(toForm(saved)) !== JSON.stringify(form));

  // Unsaved changes: ask before leaving the page, through a link in the app
  // or by closing or reloading the tab.
  useEffect(() => {
    if (!changed) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    const onClick = (event: MouseEvent) => {
      const link = (event.target as HTMLElement | null)?.closest?.("a[href]");
      if (!link || link.getAttribute("target") === "_blank" || link.hasAttribute("download")) return;
      if (!window.confirm(t("Leave without saving your changes?"))) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [changed]);
  const hasPreview = preview.some((place) => place.date || place.time || place.location_name);

  return (
    <section className="page-content" aria-labelledby="event-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("SAVE THE DATE")}</p>
          <PageTitle id="event-title">{t("The event")}</PageTitle>
          <p className="page-description">
            {t(
              "Where and when the wedding takes place. Everyone comes to the restaurant; the church and City Hall are only for the guests you tick. Guests see their places on their RSVP link.",
            )}
          </p>
        </div>
      </div>

      {form === null ? (
        error ? (
          <div className="report-error">{error}</div>
        ) : (
          <Loading variant="cards" rows={2} />
        )
      ) : (
        <>
          <div className="event-layout">
            <form className="insight-panel event-form" onSubmit={save}>
              {/* View-only accounts see the settings, disabled. */}
              <fieldset className="view-only-fields" disabled={!canEdit}>
                {SLOTS.map(({ slot, title, who, choose, none }) => {
                  const options = venues.filter(
                    (item) => typeOf(item) === slot || String(item.id) === form[slot].venue_id,
                  );
                  const venue = venueOf(slot);
                  return (
                    <fieldset key={slot} className={`event-slot is-${slot}`}>
                      <legend>
                        <PlaceIcon kind={slot} />
                        {t(title)}
                      </legend>
                      <p className="field-hint">{t(who)}</p>
                      <div className="form-grid">
                        <label className="form-field">
                          <span>{t("Date")}</span>
                          <input
                            type="date"
                            value={form[slot].date}
                            onChange={(e) => set(slot, "date")(e.target.value)}
                          />
                          {slot !== "restaurant" && (
                            <small className="field-hint">{t("Empty: the same day as the party.")}</small>
                          )}
                        </label>
                        <label className="form-field">
                          <span>{t("Time")}</span>
                          <input
                            type="time"
                            value={form[slot].time}
                            onChange={(e) => set(slot, "time")(e.target.value)}
                          />
                        </label>
                        <label className="form-field is-wide">
                          <span>{t("Venue")}</span>
                          <select value={form[slot].venue_id} onChange={(e) => set(slot, "venue_id")(e.target.value)}>
                            <option value="">{options.length ? t(choose) : t(none)}</option>
                            {options.map((item) => (
                              <option key={item.id} value={String(item.id)}>
                                {item.name}
                              </option>
                            ))}
                          </select>
                          {canEdit && options.length === 0 && (
                            <small className="field-hint">
                              <PlannerLink href="/venues">
                                {t("Add one on the Venues page, with this venue type.")}
                              </PlannerLink>
                            </small>
                          )}
                        </label>
                      </div>
                      {canEdit && venue && !venue.address && !venue.map_url && (
                        <p className="inline-notice">
                          {t(
                            "This venue has no address or map link yet. Add them on the Venues page so guests can find it.",
                          )}
                        </p>
                      )}
                    </fieldset>
                  );
                })}
              </fieldset>
              {canEdit && (
                <>
                  <small className="field-hint">
                    {t("The address and map link come from the venue.")}{" "}
                    <PlannerLink href="/venues">{t("Edit them on the Venues page.")}</PlannerLink>
                  </small>
                  {error && (
                    <p className="form-error" role="alert">
                      {error}
                    </p>
                  )}
                  {/* Sticks to the bottom of the screen while there is something to save. */}
                  <div className={`event-actions${changed ? " is-pending" : ""}`}>
                    {changed && <span className="event-actions-note">{t("You have unsaved changes.")}</span>}
                    <button
                      className="button button-primary"
                      type="submit"
                      disabled={saving || !changed}
                      aria-busy={saving}
                    >
                      {saving ? t("Saving...") : t("Save changes")}
                    </button>
                  </div>
                </>
              )}
            </form>

            <aside className="insight-panel event-preview">
              <p className="eyebrow">{t("WHAT GUESTS SEE")}</p>
              {hasPreview ? (
                <InvitationPlaces places={preview} />
              ) : (
                <p className="panel-empty">{t("Nothing set yet. Guests only see the question.")}</p>
              )}
              {preview.length > 1 && (
                <p className="field-hint">{t("Each guest only sees the ceremonies they are ticked for.")}</p>
              )}
              {changed && <p className="field-hint">{t("Not saved yet.")}</p>}
            </aside>
          </div>

          <div className="ceremony-guests-grid">
            <CeremonyGuests ceremony="church" guests={guests} onSaved={(list) => guestsSaved("attends_church", list)} />
            <CeremonyGuests
              ceremony="city_hall"
              guests={guests}
              onSaved={(list) => guestsSaved("attends_city_hall", list)}
            />
          </div>
        </>
      )}
    </section>
  );
}
