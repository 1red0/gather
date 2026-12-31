import type { Insertable, Kysely } from "kysely";

import { audited } from "@/server/audit/record";
import type { Database } from "@/server/db";
import type { EventDetailsTable } from "@/server/db/tables/weddings";

export type Executor = Kysely<Database>;

/** The single event row (the first one, should there ever be more). */
export async function findRow(db: Executor) {
  return db.selectFrom("event_details").selectAll().orderBy("id").limit(1).executeTakeFirst();
}

export type EventRow = NonNullable<Awaited<ReturnType<typeof findRow>>>;

/** Changes some of the event row, in the history; answers with the entry, so the screen can offer Undo (null when nothing changed). */
export async function changeRow(
  trx: Executor,
  values: Partial<Insertable<EventDetailsTable>>,
  summary: string,
): Promise<number | null> {
  const existing = await findRow(trx);
  let changeId: number | null = null;
  await audited(
    trx,
    {
      action: existing ? "update" : "create",
      entity: "event_details",
      refs: existing ? [{ table: "event_details", id: existing.id }] : [],
      onRecorded: (id) => (changeId = id),
    },
    async () => {
      if (existing) {
        await trx.updateTable("event_details").set(values).where("id", "=", existing.id).execute();
        return { result: null, summary };
      }
      const row = await trx
        .insertInto("event_details")
        .values({ event_date: null, event_time: null, venue_id: null, ...values })
        .returning("id")
        .executeTakeFirstOrThrow();
      return { result: null, summary, created: [{ table: "event_details", id: row.id }] };
    },
  );
  return changeId;
}
