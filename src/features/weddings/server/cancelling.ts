/*
 * A wedding that no longer takes place. Its owner cancels it, and can take that
 * back: until it is deleted, CANCELLED_DAYS later, its members can only look at
 * the plan and download it, and RSVP links say that there is no wedding.
 *
 * Nothing runs on a clock here, so it goes the next time anyone opens the app.
 */
import type { DB } from "@/server/db";
import { reportError } from "@/server/monitoring";
import { CANCELLED_DAYS, type Wedding } from "@/shared/domain/weddings";
import { refuse } from "@/shared/errors";

import { eraseWeddings, findWedding } from "./weddings";

const CANCELLED_MS = CANCELLED_DAYS * 24 * 60 * 60 * 1000;

async function setCancelled(db: DB, id: number, cancelled_at: number | null): Promise<Wedding> {
  const wedding = await findWedding(db, id);
  if (!wedding.can_delete) throw refuse(403, "ownerOnlyCancel");
  // Cancelled again, it keeps the days it had left.
  if (cancelled_at !== null && wedding.cancelled_at !== null) return wedding;
  await db.updateTable("events").set({ cancelled_at }).where("id", "=", id).execute();
  return { ...wedding, cancelled_at };
}

export const cancelWedding = (db: DB, id: number) => setCancelled(db, id, Date.now());

/** The wedding takes place after all. */
export const restoreWedding = (db: DB, id: number) => setCancelled(db, id, null);

/** Deletes one, unless that was taken back since. */
const eraseOverdue = (db: DB, id: number, over: number) =>
  db.transaction().execute(async (trx) => {
    // Written as it is, so that nobody takes it back while it is being deleted.
    const still = await trx
      .updateTable("events")
      .set((eb) => ({ name: eb.ref("name") }))
      .where("id", "=", id)
      .where("cancelled_at", "<=", over)
      .executeTakeFirst();
    if (Number(still.numUpdatedRows)) await eraseWeddings(trx, [id]);
  });

/** Deletes the weddings cancelled long enough ago. One that can't be deleted now is tried again the next time. */
export async function eraseCancelled(db: DB): Promise<void> {
  const over = Date.now() - CANCELLED_MS;
  try {
    const overdue = await db.selectFrom("events").select("id").where("cancelled_at", "<=", over).execute();
    for (const { id } of overdue) await eraseOverdue(db, id, over);
  } catch (error) {
    // Nobody is kept out of the app for it.
    reportError("Could not delete a cancelled wedding", error);
  }
}
