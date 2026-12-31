"use client";

import { useCallback, useState } from "react";

import { CEREMONIES } from "@/shared/domain/enums";
import { t } from "@/shared/i18n";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { useCanEdit } from "@/shared/ui/PlannerContext";
import { PlannerLink } from "@/shared/ui/PlannerLink";

import { useEventForm } from "../hooks/useEventForm";
import { withCeremonySaved } from "../model/ceremony-guests";
import type { EventData } from "../model/event-data";
import { invitationPreview, isAfterParty } from "../model/event-form";
import { CeremonyGuests } from "./CeremonyGuests";
import { EventPreview } from "./EventPreview";
import { EventSlotFields } from "./EventSlotFields";
import { MoveWedding } from "./MoveWedding";

/** Sticks to the bottom of the screen while there is something to save. */
const SaveBar = ({ changed, busy }: { changed: boolean; busy: boolean }) => (
  <div className={`event-actions${changed ? " is-pending" : ""}`}>
    {changed && <span className="event-actions-note">{t("You have unsaved changes.")}</span>}
    <button className="button button-primary" type="submit" disabled={busy || !changed} aria-busy={busy}>
      {busy ? t("Saving...") : t("Save changes")}
    </button>
  </div>
);

/** The three places' form, what guests will see of it, and who comes to each ceremony. */
export function EventEditor({ event, venues, guests: loadedGuests }: EventData) {
  const canEdit = useCanEdit();
  const [guests, setGuests] = useState(loadedGuests);
  const showGuests = useCallback((fresh: EventData) => setGuests(fresh.guests), []);
  const { form, change, changed, busy, error, save, moving } = useEventForm(event, showGuests);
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
                guests={guests}
                afterParty={isAfterParty(slot, form)}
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
      {moving && <MoveWedding {...moving} />}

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
