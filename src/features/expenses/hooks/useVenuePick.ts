"use client";

import { useToastAction } from "@/shared/hooks/useAction";
import { useUndoToast } from "@/shared/hooks/useUndo";
import type { VenueChoice } from "@/shared/domain/records";
import { t } from "@/shared/i18n";

import { pickVenue, type PickedVenues } from "../model/venue-choice";
import type { VenueType } from "../model/venues";

/** Picks the venue of a type that counts in the total, with a way back to the one before. */
export function useVenuePick(picked: PickedVenues, onPicked: () => void) {
  const { busy, run } = useToastAction();
  const sayUndo = useUndoToast();

  async function choose(type: VenueType, id: number | null) {
    await pickVenue(type, id);
    onPicked();
  }

  const pick = (type: VenueType, venue: VenueChoice) =>
    run(async () => {
      const before = picked[type];
      await choose(type, venue.id);
      sayUndo(t("{name} is now in the total.", { name: venue.name }), () => choose(type, before));
    });

  return { busy, pick };
}
