import type { Guest, Venue } from "@/shared/domain/records";
import { t } from "@/shared/i18n";
import { PlannerLink } from "@/shared/ui/PlannerLink";

import { tooFewPlaces, type TooFewPlaces } from "../model/venue-capacity";

/** "Room for 50, 81 coming, 154 invited". */
export const placesText = ({ capacity, coming, invited }: TooFewPlaces): string =>
  t("Room for {capacity}, {coming} coming, {invited} invited", { capacity, coming, invited });

/** Says when a restaurant holds fewer people than come, or than may still come; nothing while they all fit. */
export function CapacityWarning({
  venue,
  guests,
  withLink = false,
}: {
  venue: Venue;
  guests: Guest[];
  /** On a page where the venue itself isn't shown. */
  withLink?: boolean;
}) {
  const places = tooFewPlaces(venue, guests);
  if (!places) return null;
  const { name } = venue;
  return (
    <p className={`inline-notice${places.isOver ? "" : " is-quiet"}`} role="status">
      {places.isOver
        ? t("{name} is too small for everyone who comes.", { name })
        : t("{name} is too small if those who haven't answered come too.", { name })}{" "}
      <strong>{placesText(places)}.</strong>
      {withLink && (
        <>
          {" "}
          <PlannerLink href="/venues">{t("See the venues")}</PlannerLink>
        </>
      )}
    </p>
  );
}
