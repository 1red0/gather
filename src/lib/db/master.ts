import type { Kysely } from "kysely";

/**
 * Makes the admin of the first wedding the master account, on a database that
 * had accounts before there was one. Used by the migration that brought it
 * and when a copy of an older database is brought in (copy.ts).
 *
 * `users.role` still says who was the admin before there were several
 * weddings (newer accounts all have "viewer" there), so handing the wedding
 * over since doesn't change who is chosen.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function chooseMaster(db: Kysely<any>): Promise<void> {
  const admin =
    (await db.selectFrom("users").select("id").where("role", "=", "admin").orderBy("id").limit(1).executeTakeFirst()) ??
    (await db
      .selectFrom("event_members")
      .select("user_id as id")
      .where("role", "=", "admin")
      .orderBy("event_id")
      .orderBy("id")
      .limit(1)
      .executeTakeFirst());
  if (admin) await db.updateTable("users").set({ master: 1 }).where("id", "=", admin.id).execute();
}
