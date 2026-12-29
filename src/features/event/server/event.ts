import type { Insertable, Kysely } from "kysely";

import { audited } from "@/server/audit";
import type { Database, DB } from "@/server/db";
import type { EventDetailsTable } from "@/server/db/types";
import {
  DEFAULT_LOOK,
  MAX_COUPLE_NAMES,
  type Ceremony,
  type InvitationDesign,
  type Lettering,
  type Look,
  type Material,
  type Palette,
  type VenueType,
} from "@/shared/domain/enums";
import type { EventDetailsInput, EventVenuesInput, InvitationInput, WeddingBudget } from "@/shared/domain/schemas";
import { HttpError } from "@/server/http";

type Executor = Kysely<Database>;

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

/** The venue type each slot of the event takes. */
const SLOT_TYPE: Record<"venue_id" | "church_venue_id" | "city_hall_venue_id", VenueType> = {
  venue_id: "restaurant",
  church_venue_id: "church",
  city_hall_venue_id: "city_hall",
};

const SLOT_MESSAGE: Record<VenueType, string> = {
  restaurant: "The event venue must be a restaurant",
  church: "The church ceremony needs a church venue",
  city_hall: "The civil ceremony needs a City Hall venue",
};

/** The single event row (the first one, should there ever be more). */
async function findRow(db: Executor) {
  return db.selectFrom("event_details").selectAll().orderBy("id").limit(1).executeTakeFirst();
}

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

/** Each chosen venue must exist and be of the right type. */
async function checkVenues(db: Executor, input: EventVenuesInput): Promise<void> {
  for (const slot of Object.keys(SLOT_TYPE) as Array<keyof typeof SLOT_TYPE>) {
    const id = input[slot];
    if (id == null) continue;
    const venue = await db.selectFrom("venues").select(["id", "venue_type"]).where("id", "=", id).executeTakeFirst();
    if (!venue) throw new HttpError(422, "Selected venue does not exist");
    if (venue.venue_type !== SLOT_TYPE[slot]) throw new HttpError(422, SLOT_MESSAGE[SLOT_TYPE[slot]]);
  }
}

/** Writes the given event details, inside the caller's transaction; recorded in the history like any other change. */
export async function writeEventDetails(
  trx: Executor,
  input: Partial<Insertable<EventDetailsTable>>,
): Promise<EventDetails> {
  const existing = await findRow(trx);
  if (existing) {
    const ref = { table: "event_details" as const, id: existing.id };
    return audited(trx, { action: "update", entity: "event_details", refs: [ref] }, async () => {
      await trx.updateTable("event_details").set(input).where("id", "=", existing.id).execute();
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

/** The wedding's colours: green until the couple picks others. */
export async function getPalette(db: Executor): Promise<Palette> {
  return (await findRow(db))?.palette ?? "green";
}

/** Changes some of the event row, in the history; answers with the entry, so the screen can offer Undo (null when nothing changed). */
async function changeRow(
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

/** Changes the wedding's colours. */
export async function savePalette(db: DB, palette: Palette): Promise<{ palette: Palette; change_id: number | null }> {
  const change_id = await db
    .transaction()
    .execute((trx) => changeRow(trx, { palette }, `Changed the wedding colours to ${palette}`));
  return { palette, change_id };
}

/** How the app is decorated for this wedding. */
export async function getLook(db: Executor): Promise<Look> {
  return (await findRow(db))?.look ?? DEFAULT_LOOK;
}

/** What a page needs to look like this wedding's from its first paint. */
export async function getAppearance(
  db: Executor,
): Promise<{ palette: Palette; look: Look; lettering: Lettering; material: Material }> {
  const row = await findRow(db);
  return {
    palette: row?.palette ?? "green",
    look: row?.look ?? DEFAULT_LOOK,
    lettering: row?.lettering ?? "simple",
    material: row?.material ?? "smooth",
  };
}

export async function saveLook(db: DB, look: Look): Promise<{ look: Look; change_id: number | null }> {
  const change_id = await db
    .transaction()
    .execute((trx) => changeRow(trx, { look }, `Changed the app's look to ${look}`));
  return { look, change_id };
}

/** What titles are written in, whatever the look. */
export async function getLettering(db: Executor): Promise<Lettering> {
  return (await findRow(db))?.lettering ?? "simple";
}

export async function saveLettering(
  db: DB,
  lettering: Lettering,
): Promise<{ lettering: Lettering; change_id: number | null }> {
  const change_id = await db
    .transaction()
    .execute((trx) => changeRow(trx, { lettering }, `Changed the app's lettering to ${lettering}`));
  return { lettering, change_id };
}

/** What pages and cards look made of, whatever the look. */
export async function getMaterial(db: Executor): Promise<Material> {
  return (await findRow(db))?.material ?? "smooth";
}

export async function saveMaterial(
  db: DB,
  material: Material,
): Promise<{ material: Material; change_id: number | null }> {
  const change_id = await db
    .transaction()
    .execute((trx) => changeRow(trx, { material }, `Changed the app's material to ${material}`));
  return { material, change_id };
}

/** The most the couple wants to spend in all; without a budget the amount is null. */
export async function getWeddingBudget(db: Executor): Promise<WeddingBudget> {
  const row = await findRow(db);
  return { amount: row?.budget_amount ?? null, currency: row?.budget_currency ?? "RON" };
}

export async function saveWeddingBudget(
  db: DB,
  { amount, currency }: WeddingBudget,
): Promise<WeddingBudget & { change_id: number | null }> {
  const values = { budget_amount: amount, budget_currency: amount === null ? null : currency };
  const summary = amount === null ? "Removed the wedding budget" : `Set the wedding budget to ${amount} ${currency}`;
  const change_id = await db.transaction().execute((trx) => changeRow(trx, values, summary));
  return { amount, currency, change_id };
}

/** What a guest's link opens with: the drawing, and the words the couple put on it. */
export interface InvitationCard {
  design: InvitationDesign;
  names: string;
  message: string | null;
}

/** The invitation as set up; `design` is null while links open the form directly. */
export async function getInvitationSettings(
  db: Executor,
): Promise<InvitationInput & { suggested_names: string | null; event_date: string | null }> {
  const row = await findRow(db);
  const couple = await db
    .selectFrom("guests")
    .select(["name", "guest_type"])
    .where("guest_type", "in", ["bride", "groom"])
    .orderBy("guest_type")
    .orderBy("id")
    .execute();
  const names = couple.map((guest) => guest.name).join(" & ");
  return {
    design: row?.invitation_design ?? null,
    names: row?.invitation_names ?? null,
    message: row?.invitation_message ?? null,
    // To start from, when it fits.
    suggested_names: couple.length === 2 && names.length <= MAX_COUPLE_NAMES ? names : null,
    event_date: row?.event_date ?? null,
  };
}

/** The invitation guests see, or null when there is none. */
export async function getInvitationCard(db: Executor): Promise<InvitationCard | null> {
  const row = await findRow(db);
  if (!row?.invitation_design || !row.invitation_names) return null;
  return { design: row.invitation_design, names: row.invitation_names, message: row.invitation_message };
}

export async function saveInvitationSettings(
  db: DB,
  input: InvitationInput,
): Promise<InvitationInput & { change_id: number | null }> {
  const values = { invitation_design: input.design, invitation_names: input.names, invitation_message: input.message };
  const change_id = await db.transaction().execute((trx) => changeRow(trx, values, "Changed the guests' invitation"));
  return { ...input, change_id };
}

/** What a guest sees of one place on their invitation. */
export interface InvitationPlace extends Place {
  kind: "restaurant" | Ceremony;
  date: string | null;
  time: string | null;
}

/**
 * The places on an invitation, in the order of the day: City Hall and church
 * (only when someone on the invitation attends and the ceremony is set up),
 * then the party. A ceremony without its own date takes the event date.
 */
export function invitationPlaces(event: EventDetails, attends: Record<Ceremony, boolean>): InvitationPlace[] {
  const places: InvitationPlace[] = [];
  for (const kind of ["city_hall", "church"] as const) {
    const ceremony = event[kind];
    const set = ceremony.venue_id != null || ceremony.date != null || ceremony.time != null;
    if (!attends[kind] || !set) continue;
    places.push({
      kind,
      date: ceremony.date ?? event.event_date,
      time: ceremony.time,
      location_name: ceremony.location_name,
      location_address: ceremony.location_address,
      location_url: ceremony.location_url,
    });
  }
  places.push({
    kind: "restaurant",
    date: event.event_date,
    time: event.event_time,
    location_name: event.location_name,
    location_address: event.location_address,
    location_url: event.location_url,
  });
  return places;
}
