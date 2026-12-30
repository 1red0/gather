/**
 * Who sees the budget and the gifts. Members and open invitations keep what
 * they had, which was everything; an admin takes it away.
 */

import type { AnyDb } from "./ddl";

const TABLES = ["event_members", "event_invites"];

export async function up(db: AnyDb): Promise<void> {
  for (const table of TABLES)
    await db.schema
      .alterTable(table)
      .addColumn("budget", "text", (col) => col.notNull().defaultTo("see"))
      .execute();
}

export async function down(db: AnyDb): Promise<void> {
  for (const table of TABLES) await db.schema.alterTable(table).dropColumn("budget").execute();
}
