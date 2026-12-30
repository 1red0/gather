import { longDate } from "@/shared/client/event-details";
import { t } from "@/shared/i18n";

import type { RsvpLink } from "../../model/rsvp-link";
import { phaseOf } from "../../model/wedding-day";

/** Told to whoever may still have the old date in mind. */
export function DateChanged({ link }: { link: RsvpLink }) {
  const { event, previous_date: before } = link;
  if (!before || !event?.event_date || phaseOf(link) === "after") return null;
  return (
    <p className="inline-notice">
      <strong>{t("The date has changed.")}</strong>{" "}
      {t("The wedding is now on {now}, not on {before}.", {
        now: longDate(event.event_date),
        before: longDate(before),
      })}
    </p>
  );
}
