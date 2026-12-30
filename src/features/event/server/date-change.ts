/** The date the wedding was moved from, which guests who had their link may still have in mind. */
import { type EventRow, type Executor, findRow } from "./event-row";

async function someGuest(db: Executor, answeredSince?: number): Promise<boolean> {
  const guests = db.selectFrom("guests").select("id").limit(1);
  const found = await (
    answeredSince === undefined
      ? guests.where("rsvp_token", "is not", null)
      : guests.where("rsvp_responded_at", ">=", answeredSince)
  ).executeTakeFirst();
  return found !== undefined;
}

/** The date guests last knew: the one before, while nobody answered since it was changed. */
async function dateKnown(
  db: Executor,
  { event_date, previous_date, date_changed_at }: EventRow,
): Promise<string | null> {
  if (!previous_date || date_changed_at === null) return event_date;
  if (event_date && (await someGuest(db, Number(date_changed_at)))) return event_date;
  return previous_date;
}

/** What to write next to a new date, so that the links can say that it changed. */
export async function noteDateChange(
  db: Executor,
  row: EventRow,
  date: string | null,
): Promise<{ previous_date?: string | null; date_changed_at?: number | null }> {
  if (date === row.event_date) return {};
  const known = await dateKnown(db, row);
  if (!known || known === date || !(await someGuest(db))) return { previous_date: null, date_changed_at: null };
  return { previous_date: known, date_changed_at: Date.now() };
}

/** The date from before, for a guest who last answered then: null when they answered since, or it never changed. */
export async function previousDate(db: Executor, answeredAt: number | null): Promise<string | null> {
  const row = await findRow(db);
  if (!row?.event_date || !row.previous_date || row.date_changed_at === null) return null;
  return answeredAt !== null && answeredAt >= Number(row.date_changed_at) ? null : row.previous_date;
}
