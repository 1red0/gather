"use client";

import { api, listAll } from "@/shared/client/api";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { useOnReturn } from "@/shared/hooks/useOnReturn";
import { t } from "@/shared/i18n";
import { Loading } from "@/shared/ui/Loading";
import { PageTitle } from "@/shared/ui/PageTitle";

import { withCeremonySaved } from "../model/ceremony-guests";
import type { PlannerEvent } from "../model/event-form";
import { type EventData, EventEditor } from "./EventEditor";

async function loadEvent(): Promise<EventData> {
  const [event, venues, guests] = await Promise.all([
    api<PlannerEvent>("/api/v1/event"),
    listAll("venues"),
    listAll("guests"),
  ]);
  return { event, venues, guests };
}

/**
 * The wedding's places: the restaurant (everyone) and the church and City
 * Hall ceremonies (only some guests), each with its date, time and venue.
 * Addresses and map links come from the venues. Below, the planner ticks
 * who comes to each ceremony. Guests see all of it on their RSVP link.
 */
export function EventSettings() {
  const { data, setData, error, reload } = useLoaded(loadEvent, t("Could not load the event details."));
  useOnReturn(reload);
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
      {data ? (
        <EventEditor
          {...data}
          onGuestsSaved={(ceremony, saved) =>
            setData((current) => current && { ...current, guests: withCeremonySaved(current.guests, ceremony, saved) })
          }
        />
      ) : (
        <Loading variant="cards" rows={2} error={error} onRetry={reload} />
      )}
    </section>
  );
}
