import type { Insertable } from "kysely";

import { audited } from "@/server/audit/record";
import type { DB } from "@/server/db";
import type { EventDetailsTable } from "@/server/db/tables/weddings";
import type { VenueType } from "@/shared/domain/enums";
import type { EventDetailsInput, EventVenuesInput } from "@/shared/domain/schemas/event";
import type { RefusalCode } from "@/shared/domain/refusals";
import { refuse } from "@/shared/errors";

import { noteDateChange } from "./date-change";
import { type EventRow, type Executor, findRow } from "./event-row";

/** A place as guests see it: read from the venue, so editing the venue updates every RSVP link. */
export interface Place {
  location_name: string | null;
  location_address: string | null;
  location_url: string | null;
}

/** A ceremony some guests attend (church, City Hall). An empty date means the event date. */
export interface CeremonyDetails extends Place {
  venue_id: number | null;
  date: string | null;
  time: string | null;
}

/**
 * When and where the wedding is. The party is at the restaurant (venue_id),
 * where everyone goes; the church and City Hall ceremonies are only for the
 * guests ticked for them. Every field may still be empty.
 */
export interface EventDetails extends Place {
  event_date: string | null;
  event_time: string | null;
  venue_id: number | null;
  church: CeremonyDetails;
  city_hall: CeremonyDetails;
}

const NO_PLACE: Place = { location_name: null, location_address: null, location_url: null };

const EMPTY_CEREMONY: CeremonyDetails = { venue_id: null, date: null, time: null, ...NO_PLACE };

/** The venue types each slot of the event takes: a ceremony can also be held at a restaurant. */
const SLOT_TYPES: Record<"venue_id" | "church_venue_id" | "city_hall_venue_id", VenueType[]> = {
  venue_id: ["restaurant"],
  church_venue_id: ["church", "restaurant"],
  city_hall_venue_id: ["city_hall", "restaurant"],
};

const WRONG_VENUE: Record<keyof typeof SLOT_TYPES, RefusalCode> = {
  venue_id: "restaurantNeeded",
  church_venue_id: "churchNeeded",
  city_hall_venue_id: "cityHallNeeded",
};

async function loadPlaces(db: Executor, ids: Array<number | null>): Promise<Map<number, Place>> {
  const wanted = ids.filter((id): id is number => id != null);
  if (!wanted.length) return new Map();
  const rows = await db
    .selectFrom("venues")
    .select(["id", "name", "address", "map_url"])
    .where("id", "in", wanted)
    .execute();
  return new Map(
    rows.map((row) => [
      row.id,
      { location_name: row.name, location_address: row.address, location_url: row.map_url ?? null },
    ]),
  );
}

export async function getEventDetails(db: Executor): Promise<EventDetails> {
  const row = await findRow(db);
  if (!row)
    return {
      event_date: null,
      event_time: null,
      venue_id: null,
      ...NO_PLACE,
      church: { ...EMPTY_CEREMONY },
      city_hall: { ...EMPTY_CEREMONY },
    };
  const places = await loadPlaces(db, [row.venue_id, row.church_venue_id, row.city_hall_venue_id]);
  const ceremony = (venueId: number | null, date: string | null, time: string | null): CeremonyDetails => {
    const place = venueId == null ? undefined : places.get(venueId);
    return { venue_id: place ? venueId : null, date, time, ...(place ?? NO_PLACE) };
  };
  const main = row.venue_id == null ? undefined : places.get(row.venue_id);
  return {
    event_date: row.event_date,
    event_time: row.event_time,
    venue_id: main ? row.venue_id : null,
    ...(main ?? NO_PLACE),
    church: ceremony(row.church_venue_id, row.church_date, row.church_time),
    city_hall: ceremony(row.city_hall_venue_id, row.city_hall_date, row.city_hall_time),
  };
}

/** Each chosen venue must exist and be of a type that fits. */
export async function checkVenues(db: Executor, input: EventVenuesInput): Promise<void> {
  for (const slot of Object.keys(SLOT_TYPES) as Array<keyof typeof SLOT_TYPES>) {
    const id = input[slot];
    if (id == null) continue;
    const venue = await db.selectFrom("venues").select(["id", "venue_type"]).where("id", "=", id).executeTakeFirst();
    if (!venue) throw refuse(422, "noSuchVenue");
    if (!SLOT_TYPES[slot].includes(venue.venue_type)) throw refuse(422, WRONG_VENUE[slot]);
  }
}

/** The event's fields to write; one that is undefined stays as it is. */
type EventChange = {
  [Field in keyof Insertable<EventDetailsTable>]?: Insertable<EventDetailsTable>[Field] | undefined;
};

/** Writes them over the row there is; the caller records it. */
export async function updateEvent(trx: Executor, existing: EventRow, input: EventChange): Promise<void> {
  const moved = input.event_date === undefined ? {} : await noteDateChange(trx, existing, input.event_date);
  await trx
    .updateTable("event_details")
    .set({ ...input, ...moved })
    .where("id", "=", existing.id)
    .execute();
}

/** Writes the given event details, inside the caller's transaction; recorded in the history like any other change. */
export async function writeEventDetails(trx: Executor, input: EventChange): Promise<EventDetails> {
  const existing = await findRow(trx);
  if (existing) {
    const ref = { table: "event_details" as const, id: existing.id };
    return audited(trx, { action: "update", entity: "event_details", refs: [ref] }, async () => {
      await updateEvent(trx, existing, input);
      return { result: await getEventDetails(trx), summary: "Edited the event details" };
    });
  }
  return audited(trx, { action: "create", entity: "event_details", refs: [] }, async () => {
    const row = await trx
      .insertInto("event_details")
      .values({ event_date: null, event_time: null, venue_id: null, ...input })
      .returning("id")
      .executeTakeFirstOrThrow();
    return {
      result: await getEventDetails(trx),
      summary: "Edited the event details",
      created: [{ table: "event_details", id: row.id }],
    };
  });
}

/** Replaces the event details. */
export async function saveEventDetails(db: DB, input: EventDetailsInput): Promise<EventDetails> {
  return db.transaction().execute(async (trx) => {
    await checkVenues(trx, input);
    return writeEventDetails(trx, input);
  });
}

/** Picks some of the event's venues. The dates and the other venues stay as they are, even when someone changes them at the same time. */
export async function pickEventVenues(db: DB, picked: EventVenuesInput): Promise<EventDetails> {
  return db.transaction().execute(async (trx) => {
    await checkVenues(trx, picked);
    return writeEventDetails(trx, picked);
  });
}
