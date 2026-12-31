import type { Kysely } from "kysely";

import { currentActor, runAs } from "@/server/actor";
import { openInSession } from "@/server/auth/session";
import type { DB } from "@/server/db";
import { EVENT_TABLES, acrossEvents } from "@/server/db/event-scope";
import type { Database } from "@/server/db/types";
import type { WeddingInput } from "@/shared/domain/schemas/weddings";
import type { OpenedWedding, Wedding } from "@/shared/domain/weddings";
import { getFileStore, hasFileStore } from "@/server/file-store";
import { reportError } from "@/server/monitoring";

import { getAppearance } from "@/features/event/server/appearance";
import { writeEventDetails } from "@/features/event/server/event";
import { ensureWeddingPartyTable } from "@/features/seating/server/tables";
import { everyCopy, weddingFolder } from "@/features/attachments/server/wedding-files";
import { refuse } from "@/shared/errors";
import { checkMayMake } from "./wedding-limit";

/*
 * The weddings a person is part of: the ones they made and the ones they were
 * added to. These work whichever wedding is open, and with none, so everything
 * here checks the membership itself instead of relying on db/event-scope.ts.
 *
 * Whoever makes a wedding owns it (`events.created_by`) until they hand it over:
 * the owner is always one of its admins (features/weddings/server/members.ts keeps it so), and
 * only they can delete it. The master account can do all of this in every
 * wedding, without being part of it.
 */

type Executor = Kysely<Database>;

function me(): number {
  const { userId } = currentActor();
  if (userId === null) throw refuse(401, "signInFirst");
  return userId;
}

/** A wedding as it is read, with the person's own place in it: none for the master account in most of them. */
interface Row extends Pick<Wedding, "id" | "name" | "date" | "owner" | "offered_to"> {
  palette: Wedding["palette"] | null;
  created_by: number | null;
  role: Wedding["role"] | null;
  offered_at: string | number | null;
  cancelled_at: string | number | null;
}

/** What a person may know of a wedding, and do with it. */
const asSeenBy =
  (userId: number, master: boolean) =>
  ({ id, name, date, palette, role: given, owner, created_by, cancelled_at, offered_at, offered_to }: Row): Wedding => {
    const role = master || given === null ? "admin" : given;
    const mine = created_by === userId;
    const can_delete = master || mine || (created_by === null && role === "admin");
    return {
      id,
      name,
      date,
      palette: palette ?? "green",
      role,
      mine,
      member: given !== null,
      owner,
      can_delete,
      cancelled_at: cancelled_at === null ? null : Number(cancelled_at),
      offered_to: can_delete ? offered_to : null,
      offered_to_me: offered_at !== null,
    };
  };

/** The signed-in person's weddings, in the order they joined them; for the master account, all the others after those. */
export async function listWeddings(db: Executor): Promise<Wedding[]> {
  const userId = me();
  const { master = false } = currentActor();
  const rows = await acrossEvents(db)
    .selectFrom("events")
    .leftJoin("event_members", (join) =>
      join.onRef("event_members.event_id", "=", "events.id").on("event_members.user_id", "=", userId),
    )
    .leftJoin("users", "users.id", "events.created_by")
    .select((eb) => [
      "events.id",
      "events.name",
      "events.created_by",
      "events.cancelled_at",
      "event_members.role",
      "event_members.offered_at",
      "users.username as owner",
      eb
        .selectFrom("event_members as offered")
        .innerJoin("users as next", "next.id", "offered.user_id")
        .select("next.username")
        .whereRef("offered.event_id", "=", "events.id")
        .where("offered.offered_at", "is not", null)
        .limit(1)
        .as("offered_to"),
      eb
        .selectFrom("event_details")
        .select("event_date")
        .whereRef("event_details.event_id", "=", "events.id")
        .orderBy("event_details.id")
        .limit(1)
        .as("date"),
      eb
        .selectFrom("event_details")
        .select("palette")
        .whereRef("event_details.event_id", "=", "events.id")
        .orderBy("event_details.id")
        .limit(1)
        .as("palette"),
    ])
    .$if(!master, (query) => query.where("event_members.id", "is not", null))
    .orderBy((eb) => eb.case().when("event_members.id", "is", null).then(1).else(0).end())
    .orderBy("event_members.id")
    .orderBy("events.id")
    .execute();
  return rows.map(asSeenBy(userId, master));
}

/** One of listWeddings(); "not found" for anybody else's. */
export async function findWedding(db: Executor, id: number): Promise<Wedding> {
  const wedding = (await listWeddings(db)).find((other) => other.id === id);
  if (!wedding) throw refuse(404, "weddingNotFound");
  return wedding;
}

/** Opens a wedding in this browser. The caller checks that the person may. */
export const opened = async (db: DB, id: number): Promise<OpenedWedding> => {
  await openInSession(db, id);
  return { id, ...(await runAs({ ...currentActor(), eventId: id }, () => getAppearance(db))) };
};

/** Opens one of listWeddings() in this browser. */
export async function openWedding(db: DB, id: number): Promise<OpenedWedding> {
  await findWedding(db, id);
  return opened(db, id);
}

/**
 * Makes a wedding, with the signed-in person as its admin, and opens it. All it
 * holds is the wedding party table, where the couple and godparents will sit.
 * Refused at the person's limit (wedding-limit.ts).
 */
export async function createWedding(db: DB, { name, date }: WeddingInput): Promise<OpenedWedding> {
  const userId = me();
  const created_at = Date.now();
  const id = await db.transaction().execute(async (trx) => {
    await checkMayMake(trx, userId);
    const event = await trx
      .insertInto("events")
      .values({ name, created_by: userId, created_at })
      .returning("id")
      .executeTakeFirstOrThrow();
    await trx
      .insertInto("event_members")
      .values({ event_id: event.id, user_id: userId, role: "admin", budget: "see", created_at })
      .execute();
    await runAs({ ...currentActor(), eventId: event.id }, async () => {
      await ensureWeddingPartyTable(trx);
      if (date) await writeEventDetails(trx, { event_date: date, event_time: null, venue_id: null });
    });
    return event.id;
  });
  return opened(db, id);
}

export async function renameWedding(db: DB, id: number, name: string): Promise<Wedding> {
  const wedding = await findWedding(db, id);
  if (wedding.role !== "admin") throw refuse(403, "adminOnlyRename");
  await db.updateTable("events").set({ name }).where("id", "=", id).execute();
  return { ...wedding, name };
}

/** Whether a wedding has an admin besides this person who can look after it: one who isn't blocked. */
export async function hasOtherAdmin(db: Executor, eventId: number, userId: number): Promise<boolean> {
  const other = await db
    .selectFrom("event_members")
    .innerJoin("users", "users.id", "event_members.user_id")
    .select("event_members.id")
    .where("event_id", "=", eventId)
    .where("event_members.role", "=", "admin")
    .where("user_id", "!=", userId)
    .where("blocked_at", "is", null)
    .executeTakeFirst();
  return Boolean(other);
}

/** Takes the signed-in person out of a wedding someone else made. Their account stays. */
export async function leaveWedding(db: DB, id: number): Promise<{ ok: true }> {
  const userId = me();
  await db.transaction().execute(async (trx) => {
    const wedding = await findWedding(trx, id);
    if (!wedding.member) throw refuse(409, "notAMember");
    if (wedding.mine) throw refuse(409, "handOverFirst");
    if (wedding.role === "admin") {
      if (!(await hasOtherAdmin(trx, id, userId))) throw refuse(409, "onlyAdmin");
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
    if (!wedding.can_delete) throw refuse(403, "ownerOnlyDelete");
    if (typedName !== wedding.name) throw refuse(422, "wrongWeddingName");
    await eraseWeddings(trx, [id]);
  });
  return { ok: true };
}

/** Deletes weddings with everything in them. The last thing in the caller's transaction, which has checked that the person may. */
export async function eraseWeddings(trx: Executor, ids: number[]): Promise<void> {
  if (!ids.length) return;
  const all = acrossEvents(trx);
  const files = await all.selectFrom("attachments").select("storage_key").where("event_id", "in", ids).execute();
  const events = await trx.selectFrom("events").select(["id", "created_at"]).where("id", "in", ids).execute();
  await all.updateTable("guests").set({ partner_id: null }).where("event_id", "in", ids).execute();
  // Guests first: they point at tables. The rest stand on their own.
  for (const table of ["guests", ...EVENT_TABLES.filter((name) => name !== "guests")] as const) {
    await all.deleteFrom(table).where("event_id", "in", ids).execute();
  }
  await trx.deleteFrom("events").where("id", "in", ids).execute();
  // A deployment with no store connected can still delete a wedding that has no files.
  if (!files.length && !hasFileStore()) return;
  // Last, as they don't come back: if the store refuses, the weddings stay too.
  try {
    const store = getFileStore();
    await store.remove(everyCopy(files.map((file) => file.storage_key)));
    // And whatever else is in their folders, such as an upload that was never finished.
    for (const event of events) await store.removeFolder(weddingFolder(event));
  } catch (error) {
    reportError("Could not delete the files of a wedding", error);
    throw refuse(502, "weddingFilesStay");
  }
}
