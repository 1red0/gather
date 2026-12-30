/** Gives the wedding another date and takes along what depends on it, as one change that one Undo puts back. */
import { audited } from "@/server/audit/record";
import type { RowRef } from "@/server/audit/snapshots";
import type { DB } from "@/server/db";
import { daysBetween, todayInRomania } from "@/shared/domain/dates";
import { PAID_TABLES, type PaidTable } from "@/shared/domain/enums";
import { isAskedAgain, movedDate, movesAlong } from "@/shared/domain/moving";
import type { EventMoveInput } from "@/shared/domain/schemas/event";

import { checkVenues, type EventDetails, getEventDetails, updateEvent, writeEventDetails } from "./event";
import { type Executor, findRow } from "./event-row";

interface DueDate extends RowRef {
  table: PaidTable | "tasks";
  due_date: string;
}

/** The open tasks and the payments that are still ahead. */
async function datesAhead(trx: Executor, today: string): Promise<DueDate[]> {
  const ahead: DueDate[] = [];
  const tasks = await trx.selectFrom("tasks").select(["id", "due_date", "done"]).execute();
  for (const { id, due_date, done } of tasks)
    if (due_date && movesAlong({ due_date, done }, today)) ahead.push({ table: "tasks", id, due_date });
  for (const table of PAID_TABLES) {
    const rows = await trx.selectFrom(table).select(["id", "due_date"]).execute();
    for (const { id, due_date } of rows)
      if (due_date && movesAlong({ due_date }, today)) ahead.push({ table, id, due_date });
  }
  return ahead;
}

async function whoAnswered(trx: Executor): Promise<RowRef[]> {
  const guests = await trx.selectFrom("guests").select(["id", "guest_type", "rsvp_status"]).execute();
  return guests.filter(isAskedAgain).map(({ id }) => ({ table: "guests", id }));
}

async function moveDates(trx: Executor, dates: DueDate[], days: number, today: string): Promise<void> {
  // One query for each day of each table, not for each row.
  const sameDay = Map.groupBy(dates, ({ table, due_date }) => `${table} ${due_date}`);
  for (const [first, ...others] of sameDay.values()) {
    if (!first) continue;
    await trx
      .updateTable(first.table)
      .set({ due_date: movedDate(first.due_date, days, today) })
      .where(
        "id",
        "in",
        [first, ...others].map(({ id }) => id),
      )
      .execute();
  }
}

/** Takes the answers back; what they wrote to the couple stays. */
async function askAgain(trx: Executor, guests: RowRef[]): Promise<void> {
  if (!guests.length) return;
  await trx
    .updateTable("guests")
    .set({ rsvp_status: "pending", rsvp_responded_at: null, church_answer: null, city_hall_answer: null })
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
    const dates = move_due_dates && days !== 0 ? await datesAhead(trx, today) : [];
    const guests = ask_again ? await whoAnswered(trx) : [];
    let change_id: number | null = null;
    const event = await audited(
      trx,
      {
        action: "update",
        entity: "event_details",
        refs: [{ table: "event_details", id: row.id }, ...dates, ...guests],
        onRecorded: (id) => (change_id = id),
      },
      async () => {
        await updateEvent(trx, row, details);
        await moveDates(trx, dates, days, today);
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
