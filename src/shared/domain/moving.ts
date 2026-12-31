/** What moves along when the wedding gets another date; the server, the question before it and the demo all ask here. */
import { addDays } from "./dates";
import { type GuestType, requiresConfirmedRsvp, type RsvpStatus } from "./enums";

/** What can have dates that move with the wedding: a task, or something that is paid for, with its instalments. */
interface Dated<Instalment> {
  due_date: string | null;
  planned_payments?: Instalment[];
  /** A task with nothing left to do. */
  done?: unknown;
}

/** How many of its dates are still ahead. */
export function datesAhead(
  { due_date, planned_payments = [], done }: Dated<{ due_on: string }>,
  today: string,
): number {
  if (done) return 0;
  return [due_date, ...planned_payments.map(({ due_on }) => due_on)].filter((day) => day !== null && day >= today)
    .length;
}

/** Where a day still ahead lands: never in the past. What is over stays. */
function movedDay(day: string, days: number, today: string): string {
  if (day < today) return day;
  const moved = addDays(day, days);
  return moved < today ? today : moved;
}

/** A row's dates once the wedding is that many days later. */
export function movedDates<Instalment extends { due_on: string }>(
  { due_date, planned_payments }: Dated<Instalment>,
  days: number,
  today: string,
) {
  return {
    due_date: due_date && movedDay(due_date, days, today),
    ...(planned_payments && {
      planned_payments: planned_payments.map((one) => ({ ...one, due_on: movedDay(one.due_on, days, today) })),
    }),
  };
}

/** Whoever answered for the old date; the couple and the godparents come on any. */
export const isAskedAgain = (guest: { guest_type: GuestType; rsvp_status: RsvpStatus }): boolean =>
  guest.rsvp_status !== "pending" && !requiresConfirmedRsvp(guest.guest_type);
