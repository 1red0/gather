import type { ReactNode } from "react";

import { formatDate } from "@/shared/client/format";
import { t } from "@/shared/i18n";

import type { RsvpLink } from "../../model/rsvp-link";
import { DateChanged } from "./DateChanged";
import { Places } from "./Places";
import { WhoInvites } from "./WhoInvites";
import { dearGuests } from "./words";

/** The respond-by date has passed without an answer: the couple takes it from here. */
export const TooLate = ({ link, switches }: { link: RsvpLink; switches: ReactNode }) => (
  <div className="rsvp-card">
    {switches}
    <WhoInvites link={link} />
    <h1>{dearGuests(link)}</h1>
    <p className="inline-notice rsvp-locked">
      {link.change_deadline
        ? t("The last day to answer here was {date}. Please let the couple know whether you can come.", {
            date: formatDate(link.change_deadline),
          })
        : t("The date to answer here has passed. Please let the couple know whether you can come.")}
    </p>
    <DateChanged link={link} />
    <Places link={link} />
  </div>
);
