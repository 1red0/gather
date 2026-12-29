"use client";

import { useState } from "react";

import { CEREMONIES } from "@/shared/domain/enums";
import type { Guest, Venue } from "@/shared/domain/records";
import { t } from "@/shared/i18n";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { useCanEdit } from "@/shared/ui/PlannerContext";
import { PlannerLink } from "@/shared/ui/PlannerLink";

import { useEventForm } from "../hooks/useEventForm";
import { withCeremonySaved } from "../model/ceremony-guests";
import { invitationPreview, type PlannerEvent } from "../model/event-form";
import { CeremonyGuests } from "./CeremonyGuests";
import { EventPreview } from "./EventPreview";
import { EventSlotFields } from "./EventSlotFields";

/** Sticks to the bottom of the screen while there is something to save. */
const SaveBar = ({ changed, busy }: { changed: boolean; busy: boolean }) => (
  <div className={`event-actions${changed ? " is-pending" : ""}`}>
    {changed && <span className="event-actions-note">{t("You have unsaved changes.")}</span>}
    <button className="button button-primary" type="submit" disabled={busy || !changed} aria-busy={busy}>
      {busy ? t("Saving...") : t("Save changes")}
    </button>
  </div>
);

export interface EventData {
  event: PlannerEvent;
  venues: Venue[];
  guests: Guest[];
}

/** The three places' form, what guests will see of it, and who comes to each ceremony. */
export function EventEditor({ event, venues, guests: loadedGuests }: EventData) {
  const canEdit = useCanEdit();
  const { form, change, changed, busy, error, save } = useEventForm(event);
  const [guests, setGuests] = useState(loadedGuests);
  return (
    <>
      <div className="event-layout">
        <form className="insight-panel event-form" onSubmit={save}>
          {/* View-only accounts see the settings, disabled. */}
          <fieldset className="view-only-fields" disabled={!canEdit}>
            {(["restaurant", "church", "city_hall"] as const).map((slot) => (
              <EventSlotFields
                key={slot}
                slot={slot}
                form={form[slot]}
                venues={venues}
                onChange={(values) => change(slot, values)}
              />
            ))}
          </fieldset>
          {canEdit && (
            <>
              <small className="field-hint">
                {t("The address and map link come from the venue.")}{" "}
                <PlannerLink href="/venues">{t("Edit them on the Venues page.")}</PlannerLink>
              </small>
              <ErrorMessage error={error} />
              <SaveBar changed={changed} busy={busy} />
            </>
          )}
        </form>
        <EventPreview places={invitationPreview(form, venues)} changed={changed} />
      </div>

      <div className="ceremony-guests-grid">
        {CEREMONIES.map((ceremony) => (
          <CeremonyGuests
            key={ceremony}
            ceremony={ceremony}
            guests={guests}
            onSaved={(saved) => setGuests((current) => withCeremonySaved(current, ceremony, saved))}
          />
        ))}
      </div>
    </>
  );
}
