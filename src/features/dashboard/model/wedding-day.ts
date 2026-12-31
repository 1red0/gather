import { daysUntil } from "@/shared/client/format";
import { longDate, type WeddingDates } from "@/shared/client/event-details";
import type { Guest } from "@/shared/domain/records";
import { t, tn } from "@/shared/i18n";

import type { Upcoming, UpcomingItem } from "./upcoming";

/** From this many days before, the last day for answers comes before anything else that is next. */
const DEADLINE_NEAR = 7;

/** The couple's names from the guest list once both are there; until then the wedding's. */
export function coupleNames(guests: Guest[], wedding: string | null): string {
  const named = (type: Guest["guest_type"]) => guests.find((guest) => guest.guest_type === type)?.name;
  const [bride, groom] = [named("bride"), named("groom")];
  return bride && groom ? `${bride} & ${groom}` : (wedding ?? t("Your wedding"));
}

/** How far the day is: "In 164 days", "The wedding is today", "3 days ago". */
export function countdown(date: string): string {
  const days = daysUntil(date);
  if (days === 0) return t("The wedding is today");
  if (days === 1) return t("The wedding is tomorrow");
  if (days < 0) return tn(-days, "{n} day ago", "{n} days ago");
  return tn(days, "In {n} day", "In {n} days");
}

/** The day with its hour, and the restaurant. */
export function whenAndWhere({ event_date, event_time, location_name }: WeddingDates): string[] {
  if (!event_date) return location_name ? [location_name] : [];
  const day = longDate(event_date);
  const moment = event_time ? `${day}, ${t("at {time}", { time: event_time })}` : day;
  return location_name ? [moment, location_name] : [moment];
}

/** "today", "tomorrow", "in 5 days", inside a sentence. */
function when(date: string): string {
  const days = daysUntil(date);
  if (days === 0) return t("today");
  return days === 1 ? t("tomorrow") : tn(days, "in {n} day", "in {n} days");
}

const isNearDeadline = ({ moment, date }: UpcomingItem) =>
  moment === "deadline" && date !== null && daysUntil(date) <= DEADLINE_NEAR;

/** The one thing to know today; null when nothing with a date is ahead. */
export function whatNeedsYou({ late, next }: Upcoming): string | null {
  const deadline = next.find(isNearDeadline);
  if (deadline?.date)
    return t("{title}: {when}. {detail}.", {
      title: deadline.title,
      when: when(deadline.date),
      detail: deadline.detail ?? "",
    });
  if (late.length) return tn(late.length, "{n} thing is overdue.", "{n} things are overdue.");
  const first = next.find(({ date }) => date !== null);
  return first?.date ? t("Next: {title}, {when}.", { title: first.title, when: when(first.date) }) : null;
}
