import type { ReactNode } from "react";

import { formatDate } from "@/shared/client/format";
import { t } from "@/shared/i18n";

import type { RsvpLink } from "../../model/rsvp-link";
import { DateChanged } from "./DateChanged";
import { phaseOf } from "../../model/wedding-day";
import { Places } from "./Places";
import { Questions } from "./Questions";
import { WhoInvites } from "./WhoInvites";
import { dearGuests, weddingDay } from "./words";

/** What there is to say to someone who never answered, by how close the wedding is. */
function lateText(link: RsvpLink): string {
  const phase = phaseOf(link);
  if (phase === "after") return t("The wedding took place on {date}.", { date: weddingDay(link) });
  if (phase === "today") return t("The wedding is today. Please call the couple if you can come.");
  if (!link.change_deadline)
    return t("The date to answer here has passed. Please let the couple know whether you can come.");
  return t("The last day to answer here was {date}. Please let the couple know whether you can come.", {
    date: formatDate(link.change_deadline),
  });
}

/** The respond-by date has passed without an answer: the couple takes it from here. */
export const TooLate = ({ link, switches }: { link: RsvpLink; switches: ReactNode }) => (
  <div className="rsvp-card">
    {switches}
    <WhoInvites link={link} />
    <h1>{dearGuests(link)}</h1>
    <p className={`inline-notice rsvp-locked${phaseOf(link) === "after" ? " is-quiet" : ""}`}>{lateText(link)}</p>
    <DateChanged link={link} />
    <Places link={link} />
    <Questions link={link} />
  </div>
);
