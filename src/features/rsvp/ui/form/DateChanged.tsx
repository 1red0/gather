import { longDate } from "@/shared/client/event-details";
import { t } from "@/shared/i18n";

import type { RsvpLink } from "../../model/rsvp-link";

/** Told to whoever may still have the old date in mind. */
export const DateChanged = ({ link: { event, previous_date: before } }: { link: RsvpLink }) =>
  before && event?.event_date ? (
    <p className="inline-notice">
      <strong>{t("The date has changed.")}</strong>{" "}
      {t("The wedding is now on {now}, not on {before}.", {
        now: longDate(event.event_date),
        before: longDate(before),
      })}
    </p>
  ) : null;
