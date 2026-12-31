import { changeRow, type Executor, findRow } from "@/features/event/server/event-row";
import { currentEventId } from "@/server/actor";
import type { DB } from "@/server/db";
import { isCoupleType } from "@/shared/domain/enums";
import { FIRST_STEPS, type FirstStep, type FirstSteps } from "@/shared/domain/first-steps";

/** Someone else is in the wedding, or has a link to join it. */
async function hasCompany(db: Executor): Promise<boolean> {
  const members = await db.selectFrom("event_members").select("id").where("event_id", "=", currentEventId()).execute();
  if (members.length > 1) return true;
  const invited = await db
    .selectFrom("event_invites")
    .select("id")
    .where("event_id", "=", currentEventId())
    .where("expires_at", ">", Date.now())
    .executeTakeFirst();
  return invited !== undefined;
}

/** How far a new wedding is. Everything is read from the plan, so a step ticks itself off. */
export async function getFirstSteps(db: Executor): Promise<FirstSteps> {
  const [event, restaurant, guests, task, partner] = await Promise.all([
    findRow(db),
    db.selectFrom("venues").select("id").where("venue_type", "=", "restaurant").limit(1).executeTakeFirst(),
    db.selectFrom("guests").select(["guest_type", "rsvp_token"]).execute(),
    db.selectFrom("tasks").select("id").limit(1).executeTakeFirst(),
    hasCompany(db),
  ]);
  const isDone: Record<FirstStep, boolean> = {
    date: Boolean(event?.event_date),
    restaurant: restaurant !== undefined,
    guests: guests.some(({ guest_type }) => !isCoupleType(guest_type)),
    partner,
    invitation: Boolean(event?.invitation_design) || guests.some(({ rsvp_token }) => rsvp_token !== null),
    tasks: task !== undefined,
  };
  return { done: FIRST_STEPS.filter((step) => isDone[step]), hidden: Boolean(event?.first_steps_hidden) };
}

/** Puts the list away for everyone in the wedding, or brings it back. */
export async function hideFirstSteps(
  db: DB,
  { hidden }: Pick<FirstSteps, "hidden">,
): Promise<{ hidden: boolean; change_id: number | null }> {
  const summary = hidden ? "Hid the first steps" : "Showed the first steps";
  const change_id = await db
    .transaction()
    .execute((trx) => changeRow(trx, { first_steps_hidden: hidden ? 1 : 0 }, summary));
  return { hidden, change_id };
}
