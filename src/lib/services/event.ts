import type { Kysely } from "kysely";

import { audited } from "@/lib/audit";
import type { Database, DB } from "@/lib/db";
import type { EventDetailsInput } from "@/lib/domain/schemas";
import { HttpError } from "@/lib/http";

type Executor = Kysely<Database>;

/**
 * When and where the wedding is. The place is one of the venues: its name,
 * address and map link are read from the venue, so editing the venue
 * updates every RSVP link. Every field may still be empty.
 */
export interface EventDetails {
  event_date: string | null;
  event_time: string | null;
  venue_id: number | null;
  location_name: string | null;
  location_address: string | null;
  location_url: string | null;
}

const EMPTY: EventDetails = {
  event_date: null,
  event_time: null,
  venue_id: null,
  location_name: null,
  location_address: null,
  location_url: null,
};

/** The single event row (the first one, should there ever be more). */
async function findRow(db: Executor) {
  return db.selectFrom("event_details").select(["id", "event_date", "event_time", "venue_id"]).orderBy("id").limit(1).executeTakeFirst();
}

export async function getEventDetails(db: Executor): Promise<EventDetails> {
  const row = await findRow(db);
  if (!row) return { ...EMPTY };
  const venue =
    row.venue_id == null
      ? undefined
      : await db.selectFrom("venues").select(["name", "address", "map_url"]).where("id", "=", row.venue_id).executeTakeFirst();
  return {
    event_date: row.event_date,
    event_time: row.event_time,
    venue_id: venue ? row.venue_id : null,
    location_name: venue?.name ?? null,
    location_address: venue?.address ?? null,
    location_url: venue?.map_url ?? null,
  };
}

/** Replaces the event details; recorded in the history like any other change. */
export async function saveEventDetails(db: DB, input: EventDetailsInput): Promise<EventDetails> {
  return db.transaction().execute(async (trx) => {
    if (input.venue_id != null) {
      const venue = await trx.selectFrom("venues").select("id").where("id", "=", input.venue_id).executeTakeFirst();
      if (!venue) throw new HttpError(422, "Selected venue does not exist");
    }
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
