import type { Kysely } from "kysely";

import { audited } from "@/lib/audit";
import type { Database, DB } from "@/lib/db";
import type { EventDetailsInput } from "@/lib/domain/schemas";

type Executor = Kysely<Database>;

/** When and where the wedding is; every field may still be empty. */
export interface EventDetails {
  event_date: string | null;
  event_time: string | null;
  location_name: string | null;
  location_address: string | null;
  location_url: string | null;
}

const EMPTY: EventDetails = { event_date: null, event_time: null, location_name: null, location_address: null, location_url: null };

/** The single event row (the first one, should there ever be more). */
async function findRow(db: Executor) {
  return db.selectFrom("event_details").selectAll().orderBy("id").limit(1).executeTakeFirst();
}

export async function getEventDetails(db: Executor): Promise<EventDetails> {
  const row = await findRow(db);
  if (!row) return { ...EMPTY };
  return {
    event_date: row.event_date,
    event_time: row.event_time,
    location_name: row.location_name,
    location_address: row.location_address,
    location_url: row.location_url,
  };
}

/** Replaces the event details; recorded in the history like any other change. */
export async function saveEventDetails(db: DB, input: EventDetailsInput): Promise<EventDetails> {
  return db.transaction().execute(async (trx) => {
    const existing = await findRow(trx);
    if (existing) {
      const ref = { table: "event_details" as const, id: existing.id };
      return audited(trx, { action: "update", entity: "event_details", refs: [ref] }, async () => {
        await trx.updateTable("event_details").set(input).where("id", "=", existing.id).execute();
        return { result: await getEventDetails(trx), summary: "Edited the event details" };
      });
    }
    return audited(trx, { action: "create", entity: "event_details", refs: [] }, async () => {
      const row = await trx.insertInto("event_details").values(input).returning("id").executeTakeFirstOrThrow();
      return {
        result: await getEventDetails(trx),
        summary: "Edited the event details",
        created: [{ table: "event_details", id: row.id }],
      };
    });
  });
}
