import type { InvitationPlace } from "@/shared/client/event-details";
import { t } from "@/shared/i18n";
import { InvitationPlaces } from "@/shared/ui/EventInfo";

/** What guests will see on their links once the form is saved. */
export function EventPreview({ places, changed }: { places: InvitationPlace[]; changed: boolean }) {
  const hasAny = places.some((place) => place.date || place.time || place.location_name);
  return (
    <aside className="insight-panel event-preview">
      <p className="eyebrow">{t("WHAT GUESTS SEE")}</p>
      {hasAny ? (
        <InvitationPlaces places={places} />
      ) : (
        <p className="panel-empty">{t("Nothing set yet. Guests only see the question.")}</p>
      )}
      {places.length > 1 && (
        <p className="field-hint">{t("Each guest only sees the ceremonies they are ticked for.")}</p>
      )}
      {changed && <p className="field-hint">{t("Not saved yet.")}</p>}
    </aside>
  );
}
