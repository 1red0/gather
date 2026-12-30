/** Gives the wedding another date and takes along what depends on it, as one change that one Undo puts back. */
import { parsePlanned } from "@/features/expenses/server/payments";
import { audited } from "@/server/audit/record";
import type { RowRef } from "@/server/audit/snapshots";
import type { DB } from "@/server/db";
import { daysBetween, todayInRomania } from "@/shared/domain/dates";
import { PAID_TABLES, type PaidTable } from "@/shared/domain/enums";
import { datesAhead, isAskedAgain, movedDates } from "@/shared/domain/moving";
import type { EventMoveInput } from "@/shared/domain/schemas/event";

import { checkVenues, type EventDetails, getEventDetails, updateEvent, writeEventDetails } from "./event";
import { type Executor, findRow } from "./event-row";

/** A row with the dates it gets. */
interface Moved {
  ref: RowRef & { table: PaidTable | "tasks" };
  values: { due_date: string | null; planned_payments?: string | null };
}

/** The open tasks, the payments and the instalments that are still ahead, on their new days. */
async function datesToMove(trx: Executor, days: number, today: string): Promise<Moved[]> {
  const moved: Moved[] = [];
  const tasks = await trx.selectFrom("tasks").select(["id", "due_date", "done"]).execute();
  for (const { id, due_date, done } of tasks) {
    if (datesAhead({ due_date, done }, today) === 0) continue;
    moved.push({ ref: { table: "tasks", id }, values: { due_date: movedDates({ due_date }, days, today).due_date } });
  }
  for (const table of PAID_TABLES) {
    const rows = await trx.selectFrom(table).select(["id", "due_date", "planned_payments"]).execute();
    for (const { id, due_date, planned_payments } of rows) {
      const dates = { due_date, planned_payments: parsePlanned(planned_payments) };
      if (datesAhead(dates, today) === 0) continue;
      const { planned_payments: planned = [], ...due } = movedDates(dates, days, today);
      const stored = planned.length ? JSON.stringify(planned) : null;
      moved.push({ ref: { table, id }, values: { ...due, planned_payments: stored } });
    }
  }
  return moved;
}

async function whoAnswered(trx: Executor): Promise<RowRef[]> {
  const guests = await trx.selectFrom("guests").select(["id", "guest_type", "rsvp_status"]).execute();
  return guests.filter(isAskedAgain).map(({ id }) => ({ table: "guests", id }));
}

async function moveDates(trx: Executor, moved: Moved[]): Promise<void> {
  // One query for the rows of a table that get the same dates, not for each row.
  const alike = Map.groupBy(moved, ({ ref, values }) => JSON.stringify([ref.table, values]));
  for (const [first, ...others] of alike.values()) {
    if (!first) continue;
    await trx
      .updateTable(first.ref.table)
      .set(first.values)
      .where(
        "id",
        "in",
        [first, ...others].map(({ ref }) => ref.id),
      )
      .execute();
  }
}

/** Takes the answers back; what they wrote to the couple stays. */
async function askAgain(trx: Executor, guests: RowRef[]): Promise<void> {
  if (!guests.length) return;
  await trx
    .updateTable("guests")
    .set({
      rsvp_status: "pending",
      rsvp_responded_at: null,
      rsvp_by_link: 0,
      church_answer: null,
      city_hall_answer: null,
    })
    .where(
      "id",
      "in",
      guests.map(({ id }) => id),
    )
    .execute();
}

export async function moveWedding(
  db: DB,
  { move_due_dates, ask_again, ...details }: EventMoveInput,
): Promise<{ event: EventDetails; change_id: number | null }> {
  return db.transaction().execute(async (trx) => {
    await checkVenues(trx, details);
    const row = await findRow(trx);
    if (!row) return { event: await writeEventDetails(trx, details), change_id: null };
    const today = todayInRomania();
    // Counted here: someone else may have moved it since the page was opened.
    const days = row.event_date ? daysBetween(row.event_date, details.event_date) : 0;
    const dates = move_due_dates && days !== 0 ? await datesToMove(trx, days, today) : [];
    const guests = ask_again ? await whoAnswered(trx) : [];
    let change_id: number | null = null;
    const event = await audited(
      trx,
      {
        action: "update",
        entity: "event_details",
        refs: [{ table: "event_details", id: row.id }, ...dates.map(({ ref }) => ref), ...guests],
        onRecorded: (id) => (change_id = id),
      },
      async () => {
        await updateEvent(trx, row, details);
        await moveDates(trx, dates);
        await askAgain(trx, guests);
        const summary = days
          ? `Moved the wedding from ${row.event_date} to ${details.event_date}`
          : "Edited the event details";
        return { result: await getEventDetails(trx), summary };
      },
    );
    return { event, change_id };
  });
}
