"use client";

import { useVenuePick } from "@/features/expenses/hooks/useVenuePick";
import { venueType } from "@/features/expenses/model/venues";
import type { ApiRecord } from "@/shared/client/api";
import type { VenueChoice } from "@/shared/domain/records";
import { t } from "@/shared/i18n";
import { useToast } from "@/shared/ui/Toast";

import type { ResourceList } from "./useResourceList";

/** Picks the wedding's venues from their list. */
export function useWeddingVenue({ picked, records, reloadAll }: ResourceList) {
  const showToast = useToast();
  const { pick: pickOf } = useVenuePick(picked, reloadAll);
  const pick = (venue: VenueChoice) => void pickOf(venueType(venue), venue);

  /** Asks whether the first venue of its type is the wedding's; false when there is nothing to ask. */
  function offer(added: ApiRecord): boolean {
    const venue = added as VenueChoice;
    const type = venueType(venue);
    if (picked[type] !== null || (records as VenueChoice[]).some((other) => venueType(other) === type)) return false;
    showToast(t("Venue added. Is it the one for your wedding?"), false, {
      label: t("Pick for the wedding"),
      onClick: () => pick(venue),
    });
    return true;
  }

  return { pick, offer };
}
