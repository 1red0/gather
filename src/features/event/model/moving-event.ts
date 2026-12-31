/** What the page offers to take along when the party gets another date. */
import { todayIso } from "@/shared/client/format";
import { addDays, daysBetween } from "@/shared/domain/dates";
import { CEREMONIES, type Ceremony } from "@/shared/domain/enums";
import { datesAhead, isAskedAgain } from "@/shared/domain/moving";
import type { PlannerData } from "@/shared/domain/records";

import type { EventForm } from "./event-form";

export interface MoveOffer {
  from: string;
  to: string;
  /** Negative when the wedding is earlier. */
  days: number;
  /** The ceremonies on a day of their own, and the day each would get. */
  ceremonies: Array<{ kind: Ceremony; date: string }>;
  /** How many due dates are still ahead: open tasks, payments and instalments. */
  dueDates: number;
  /** How many guests answered for the old date. */
  answers: number;
}

/** What is ticked in the offer. */
export interface MoveChoice {
  ceremonies: Ceremony[];
  dueDates: boolean;
  askAgain: boolean;
}

/** Whether the party had a date and gets another one. */
export const isMoved = (saved: EventForm, form: EventForm): boolean =>
  saved.restaurant.date !== "" && form.restaurant.date !== "" && saved.restaurant.date !== form.restaurant.date;

/** A ceremony that was held already, or whose date was changed by hand as well, stays where it is. */
const followingCeremonies = (saved: EventForm, form: EventForm, days: number): MoveOffer["ceremonies"] =>
  CEREMONIES.filter((kind) => saved[kind].date >= todayIso() && saved[kind].date === form[kind].date).map((kind) => ({
    kind,
    date: addDays(form[kind].date, days),
  }));

const dueDatesAhead = ({ tasks, ...plan }: PlannerData): number => {
  const paid = [
    plan.venues,
    plan.attires,
    plan.decorations,
    plan.entertainments,
    plan["photo-videos"],
    plan["other-expenses"],
  ].flat();
  const today = todayIso();
  return [...tasks, ...paid].reduce((sum, row) => sum + datesAhead(row, today), 0);
};

/** What could go along; null when nothing depends on the date yet. */
export function moveOffer(saved: EventForm, form: EventForm, plan: PlannerData): MoveOffer | null {
  const [from, to] = [saved.restaurant.date, form.restaurant.date];
  const days = daysBetween(from, to);
  const offer = {
    from,
    to,
    days,
    ceremonies: followingCeremonies(saved, form, days),
    dueDates: dueDatesAhead(plan),
    answers: plan.guests.filter(isAskedAgain).length,
  };
  return offer.ceremonies.length || offer.dueDates || offer.answers ? offer : null;
}

/** The form with the ticked ceremonies on their new days. */
export const withCeremoniesMoved = (form: EventForm, { ceremonies }: MoveOffer, ticked: Ceremony[]): EventForm => ({
  ...form,
  ...Object.fromEntries(
    ceremonies.filter(({ kind }) => ticked.includes(kind)).map(({ kind, date }) => [kind, { ...form[kind], date }]),
  ),
});
