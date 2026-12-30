/** What moves along when the wedding gets another date; the server, the question before it and the demo all ask here. */
import { addDays } from "./dates";
import { type GuestType, requiresConfirmedRsvp, type RsvpStatus } from "./enums";

/** A due date moves with the wedding while it is still ahead and there is something left to do. */
export const movesAlong = ({ due_date, done }: { due_date: string | null; done?: unknown }, today: string): boolean =>
  due_date !== null && due_date >= today && !done;

/** Where a due date lands: never in the past. */
export function movedDate(day: string, days: number, today: string): string {
  const moved = addDays(day, days);
  return moved < today ? today : moved;
}

/** Whoever answered for the old date; the couple and the godparents come on any. */
export const isAskedAgain = (guest: { guest_type: GuestType; rsvp_status: RsvpStatus }): boolean =>
  guest.rsvp_status !== "pending" && !requiresConfirmedRsvp(guest.guest_type);
