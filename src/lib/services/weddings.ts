import type { Kysely } from "kysely";

import { currentActor, runAs } from "@/lib/audit";
import { openInSession } from "@/lib/auth/session";
import type { DB } from "@/lib/db";
import { EVENT_TABLES, acrossEvents } from "@/lib/db/event-scope";
import type { Database } from "@/lib/db/types";
import type { WeddingInput } from "@/lib/domain/schemas";
import type { OpenedWedding, Wedding } from "@/lib/domain/weddings";
import { HttpError } from "@/lib/errors";
import { getFileStore, hasFileStore } from "@/lib/file-store";
import { reportError } from "@/lib/monitoring";

import { getPalette, writeEventDetails } from "./event";
import { everyCopy, weddingFolder } from "./wedding-files";
import { checkMayMake } from "./wedding-limit";

/*
 * The weddings a person is part of: the ones they made and the ones they were
 * added to. These work whichever wedding is open, and with none, so everything
 * here checks the membership itself instead of relying on db/event-scope.ts.
 *
 * Whoever makes a wedding owns it (`events.created_by`) until they hand it over:
 * the owner is always one of its admins (services/members.ts keeps it so), and
 * only they can delete it. The master account can do all of this in every
 * wedding, without being part of it.
 */

type Executor = Kysely<Database>;

function me(): number {
  const { userId } = currentActor();
  if (userId === null) throw new HttpError(401, "Authentication required");
  return userId;
}

/** The signed-in person's weddings, in the order they joined them; for the master account, all the others after those. */
export async function listWeddings(db: Executor): Promise<Wedding[]> {
  const userId = me();
  const { master = false } = currentActor();
  const rows = await acrossEvents(db)
    .selectFrom("events")
    .leftJoin("event_members", (join) => join.onRef("event_members.event_id", "=", "events.id").on("event_members.user_id", "=", userId))
    .leftJoin("users", "users.id", "events.created_by")
    .select((eb) => [
      "events.id",
      "events.name",
      "events.created_by",
      "event_members.role",
      "users.username as owner",
      eb.selectFrom("event_details").select("event_date").whereRef("event_details.event_id", "=", "events.id").orderBy("event_details.id").limit(1).as("date"),
      eb.selectFrom("event_details").select("palette").whereRef("event_details.event_id", "=", "events.id").orderBy("event_details.id").limit(1).as("palette"),
    ])
    .$if(!master, (query) => query.where("event_members.id", "is not", null))
    .orderBy((eb) => eb.case().when("event_members.id", "is", null).then(1).else(0).end())
    .orderBy("event_members.id")
    .orderBy("events.id")
    .execute();
  return rows.map(({ id, name, date, palette, role: given, owner, created_by }) => {
    const role = master || given === null ? "admin" : given;
    const mine = created_by === userId;
    return { id, name, date, palette: palette ?? "green", role, mine, member: given !== null, owner, can_delete: master || mine || (created_by === null && role === "admin") };
  });
}

/** One of listWeddings(); "not found" for anybody else's. */
async function findWedding(db: Executor, id: number): Promise<Wedding> {
  const wedding = (await listWeddings(db)).find((other) => other.id === id);
  if (!wedding) throw new HttpError(404, "Wedding not found");
  return wedding;
}

/** Opens a wedding in this browser. The caller checks that the person may. */
export const opened = async (db: DB, id: number): Promise<OpenedWedding> => {
  await openInSession(db, id);
  return { id, palette: await runAs({ ...currentActor(), eventId: id }, () => getPalette(db)) };
};

/** Opens one of listWeddings() in this browser. */
export async function openWedding(db: DB, id: number): Promise<OpenedWedding> {
  await findWedding(db, id);
  return opened(db, id);
}

/** Makes an empty wedding, with the signed-in person as its admin, and opens it. Refused at their limit (wedding-limit.ts). */
export async function createWedding(db: DB, { name, date }: WeddingInput): Promise<OpenedWedding> {
  const userId = me();
  const created_at = Date.now();
  const id = await db.transaction().execute(async (trx) => {
    await checkMayMake(trx, userId);
    const event = await trx.insertInto("events").values({ name, created_by: userId, created_at }).returning("id").executeTakeFirstOrThrow();
    await trx.insertInto("event_members").values({ event_id: event.id, user_id: userId, role: "admin", created_at }).execute();
    if (date) await runAs({ ...currentActor(), eventId: event.id }, () => writeEventDetails(trx, { event_date: date, event_time: null, venue_id: null }));
    return event.id;
  });
  return opened(db, id);
}

export async function renameWedding(db: DB, id: number, name: string): Promise<Wedding> {
  const wedding = await findWedding(db, id);
  if (wedding.role !== "admin") throw new HttpError(403, "Only an admin can rename the wedding");
  await db.updateTable("events").set({ name }).where("id", "=", id).execute();
  return { ...wedding, name };
}

/** Takes the signed-in person out of a wedding someone else made. Their account stays. */
export async function leaveWedding(db: DB, id: number): Promise<{ ok: true }> {
  const userId = me();
  await db.transaction().execute(async (trx) => {
    const wedding = await findWedding(trx, id);
    if (!wedding.member) throw new HttpError(409, "You aren't a member of this wedding");
    if (wedding.mine) throw new HttpError(409, "This wedding is yours: hand it over to another member before you leave it");
    if (wedding.role === "admin") {
      const other = await trx.selectFrom("event_members").select("id").where("event_id", "=", id).where("role", "=", "admin").where("user_id", "!=", userId).executeTakeFirst();
      if (!other) throw new HttpError(409, "You are the only admin of this wedding, so you can't leave it");
    }
    await trx.deleteFrom("event_members").where("event_id", "=", id).where("user_id", "=", userId).execute();
  });
  return { ok: true };
}

/**
 * Deletes a wedding with everything planned in it: nothing brings it back, so
 * its name has to be typed. The accounts of its members stay.
 */
export async function deleteWedding(db: DB, id: number, typedName: string): Promise<{ ok: true }> {
  await db.transaction().execute(async (trx) => {
    const wedding = await findWedding(trx, id);
    if (!wedding.can_delete) throw new HttpError(403, "Only the wedding's owner can delete it");
    if (typedName !== wedding.name) throw new HttpError(422, "This isn't the wedding's name");
    const all = acrossEvents(trx);
    const files = await all.selectFrom("attachments").select("storage_key").where("event_id", "=", id).execute();
    const event = await trx.selectFrom("events").select(["id", "created_at"]).where("id", "=", id).executeTakeFirstOrThrow();
    await all.updateTable("guests").set({ partner_id: null }).where("event_id", "=", id).execute();
    // Guests first: they point at tables. The rest stand on their own.
    for (const table of ["guests", ...EVENT_TABLES.filter((name) => name !== "guests")] as const) {
      await all.deleteFrom(table).where("event_id", "=", id).execute();
    }
    await trx.deleteFrom("events").where("id", "=", id).execute();
    // A deployment with no store connected can still delete a wedding that has no files.
    if (!files.length && !hasFileStore()) return;
    // Last, as they don't come back: if the store refuses, the wedding stays too.
    try {
      const store = getFileStore();
      await store.remove(everyCopy(files.map((file) => file.storage_key)));
      // And whatever else is in its folder, such as an upload that was never finished.
      await store.removeFolder(weddingFolder(event));
    } catch (error) {
      reportError("Could not delete the files of a wedding", error);
      throw new HttpError(502, "The wedding's files could not be deleted from the storage. Try again.");
    }
  });
  return { ok: true };
}
