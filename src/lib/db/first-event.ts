import type { Kysely } from "kysely";

/** The wedding the app was made for, when there was only one. */
export const FIRST_EVENT_ID = 1;

/**
 * Makes the first wedding, with every account as a member who may do what they
 * could before. Used by the migration that brought weddings and, for the same
 * step, when a copy of an older database is brought in (copy.ts), so it must
 * keep giving the same result.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function createFirstEvent(db: Kysely<any>): Promise<void> {
  const users = await db.selectFrom("users").select(["id", "role", "receipts"]).orderBy("id").execute();
  const owner = users.find((user) => user.role === "admin") ?? null;
  const created_at = Date.now();
  await db
    .insertInto("events")
    .values({ id: FIRST_EVENT_ID, name: "Nunta", created_by: owner?.id ?? null, created_at })
    .execute();
  for (const { id, role, receipts } of users) {
    await db
      .insertInto("event_members")
      .values({ event_id: FIRST_EVENT_ID, user_id: id, role, receipts, created_at })
      .execute();
  }
}
