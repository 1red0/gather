/** Members' private links to follow the wedding's calendar from an app of their own. */

import type { AnyDb, Ddl } from "./ddl";

const TABLE = "calendar_links";

export async function up(db: AnyDb, { id }: Ddl): Promise<void> {
  await db.schema
    .createTable(TABLE)
    .addColumn("id", "integer", id)
    .addColumn("member_id", "integer", (column) =>
      column.notNull().unique().references("event_members.id").onDelete("cascade"),
    )
    .addColumn("token_hash", "text", (column) => column.notNull().unique())
    .execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.dropTable(TABLE).execute();
}
