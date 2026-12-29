/**
 * The couple and godparents lost their seats when the wedding party table
 * was deleted, and a new one didn't seat them. Seat them there now.
 */

import type { AnyDb } from "./ddl";

export async function up(db: AnyDb): Promise<void> {
  const table: { id: number } | undefined = await db
    .selectFrom("tables")
    .select("id")
    .where("table_type", "=", "wedding_party")
    .executeTakeFirst();
  if (!table) return;
  await db
    .updateTable("guests")
    .set({ table_id: table.id })
    .where("guest_type", "in", ["bride", "groom", "godparent"])
    .where("table_id", "is", null)
    .execute();
}
