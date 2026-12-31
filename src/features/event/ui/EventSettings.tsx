"use client";

import { useFreshLoaded } from "@/shared/hooks/useLoaded";
import { t } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";
import { Loading } from "@/shared/ui/Loading";
import { PageTitle } from "@/shared/ui/PageTitle";
import { PlannerLink } from "@/shared/ui/PlannerLink";

import { withCeremonySaved } from "../model/ceremony-guests";
import { loadEvent } from "../model/event-data";
import { EventEditor } from "./EventEditor";

/**
 * The wedding's places: the restaurant (everyone) and the church and City
 * Hall ceremonies (only some guests), each with its date, time and venue.
 * Addresses and map links come from the venues. Below, the planner ticks
 * who comes to each ceremony. Guests see all of it on their RSVP link.
 */
export function EventSettings() {
  const { data, setData, error, reload } = useFreshLoaded(loadEvent, t("Could not load the event details."));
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
        <div className="heading-actions">
          <PlannerLink className="button button-secondary" href="/event/day">
            <NavIcon name="clock" />
            {t("Day plan")}
          </PlannerLink>
        </div>
      </div>
      {data ? (
        <EventEditor
          {...data}
          onReloaded={setData}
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
