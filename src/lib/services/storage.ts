import type { Kysely } from "kysely";

import { currentActor, currentEventId } from "@/lib/audit";
import { acrossEvents } from "@/lib/db/event-scope";
import type { Database } from "@/lib/db/types";
import { DEFAULT_WEDDING_LIMIT_MB, MB, type StorageOverview, type WeddingStorage } from "@/lib/domain/storage";
import { HttpError } from "@/lib/errors";

/*
 * How much space receipts may take: every wedding has a limit of its own, which
 * the master account can change, and all of them together have a total, which
 * it can change too. The limits may add up to more than that, so both are checked.
 * Sizes come from the database: asking the Blob store counts as an operation.
 */

type Executor = Kysely<Database>;

/** A little under Vercel Blob's free 1 GB. */
const DEFAULT_TOTAL_MB = 900;

/** What the master account chose; until then, what the server is set to. */
async function totalBytes(db: Executor): Promise<number> {
  const chosen = await db.selectFrom("app_settings").select("value").where("name", "=", "storage_total_mb").executeTakeFirst();
  return (chosen?.value ?? (Number(process.env.ATTACHMENTS_MAX_TOTAL_MB) || DEFAULT_TOTAL_MB)) * MB;
}

export const contactEmail = () => process.env.SUPPORT_EMAIL?.trim() || null;

const limitBytes = (limitMb: number | null) => (limitMb ?? DEFAULT_WEDDING_LIMIT_MB) * MB;

/** Bytes kept, all weddings together: removed files count until they are deleted for good. */
async function usedByAll(db: Executor): Promise<number> {
  const row = await acrossEvents(db).selectFrom("attachments").select((eb) => eb.fn.sum("size").as("total")).executeTakeFirst();
  return Number(row?.total ?? 0);
}

async function openWedding(db: Executor): Promise<Omit<WeddingStorage, "contact_email">> {
  const event = await db.selectFrom("events").select("storage_limit_mb").where("id", "=", currentEventId()).executeTakeFirstOrThrow();
  const sizes = () => db.selectFrom("attachments").select((eb) => eb.fn.sum("size").as("total"));
  const all = await sizes().executeTakeFirst();
  const removed = await sizes().where("removed_at", "is not", null).executeTakeFirst();
  return { used: Number(all?.total ?? 0), removed: Number(removed?.total ?? 0), limit: limitBytes(event.storage_limit_mb) };
}

/** The open wedding's space, for its admins. */
export async function getWeddingStorage(db: Executor): Promise<WeddingStorage> {
  if (!currentActor().admin) throw new HttpError(403, "Only an admin can see the storage");
  return { ...(await openWedding(db)), contact_email: contactEmail() };
}

/** Why a file of this size can't be added to the open wedding; null when it fits. */
export async function whyFull(db: Executor, size: number): Promise<string | null> {
  const { used, limit } = await openWedding(db);
  if (used + size > limit) {
    const email = contactEmail();
    return email
      ? `This wedding's storage for receipts is full. Permanently delete files you no longer need, or ask for more space at ${email}.`
      : "This wedding's storage for receipts is full. Permanently delete files you no longer need, or ask whoever runs the app for more space.";
  }
  if ((await usedByAll(db)) + size > (await totalBytes(db))) return "The storage for receipts is full. Remove files you no longer need, then try again.";
  return null;
}

function requireMaster(): void {
  if (!currentActor().master) throw new HttpError(403, "Only the master account can manage the storage");
}

/** The space of the whole app, and each wedding's part. */
export async function getStorageOverview(db: Executor): Promise<StorageOverview> {
  requireMaster();
  const events = await db.selectFrom("events").select(["id", "storage_limit_mb"]).orderBy("id").execute();
  const sizes = await acrossEvents(db)
    .selectFrom("attachments")
    .select((eb) => ["event_id", eb.fn.sum("size").as("total")])
    .groupBy("event_id")
    .execute();
  const usedBy = new Map(sizes.map(({ event_id, total }) => [event_id, Number(total)]));
  const weddings = events.map(({ id, storage_limit_mb }) => ({ id, used: usedBy.get(id) ?? 0, limit: limitBytes(storage_limit_mb) }));
  return { total: await totalBytes(db), used: weddings.reduce((sum, { used }) => sum + used, 0), weddings };
}

/** Gives a wedding another limit. Below what it already keeps, nothing is deleted: it only can't add more. */
export async function setStorageLimit(db: Executor, id: number, limitMb: number): Promise<StorageOverview> {
  requireMaster();
  if (limitMb * MB > (await totalBytes(db))) throw new HttpError(422, "A wedding can't have more storage than the whole app");
  const { numUpdatedRows } = await db.updateTable("events").set({ storage_limit_mb: limitMb }).where("id", "=", id).executeTakeFirst();
  if (!Number(numUpdatedRows)) throw new HttpError(404, "Wedding not found");
  return getStorageOverview(db);
}

/** Changes what all the weddings may keep together. Like a wedding's limit, a lower one deletes nothing. */
export async function setStorageTotal(db: Executor, value: number): Promise<StorageOverview> {
  requireMaster();
  await db
    .insertInto("app_settings")
    .values({ name: "storage_total_mb", value })
    .onConflict((conflict) => conflict.column("name").doUpdateSet({ value }))
    .execute();
  return getStorageOverview(db);
}
