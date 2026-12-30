import type { DB } from "../db";

/** Deletes what has run out: sessions, and invite links nobody used, with the names on them. One that was used has no end. */
export async function forgetExpired(db: DB): Promise<void> {
  const now = Date.now();
  await db.deleteFrom("sessions").where("expires_at", "<=", now).execute();
  await db.deleteFrom("event_invites").where("expires_at", "<=", now).execute();
}
