import { useParams } from "next/navigation";

import type { InvitationPlace } from "@/shared/client/event-details";
import { currentLang, t } from "@/shared/i18n";
import { PLACE_NAME } from "@/shared/client/event-details";

/** Puts a place's day, hour and address in the guest's own calendar. Not in a preview, which has no link behind it. */
export function AddToCalendar({ place: { kind, date } }: { place: InvitationPlace }) {
  const { token } = useParams<{ token?: string }>();
  if (!token || !date) return null;
  const query = new URLSearchParams({ place: kind, lang: currentLang() });
  return (
    // A plain link: the phone itself offers to add what it opens.
    <a
      className="event-calendar-link"
      href={`/api/rsvp/${encodeURIComponent(token)}/calendar?${query}`}
      aria-label={t("Add to calendar: {place}", { place: t(PLACE_NAME[kind]) })}
    >
      {t("Add to calendar")}
    </a>
  );
}
