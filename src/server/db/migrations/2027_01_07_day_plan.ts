/** The wedding day hour by hour, and the hour of a task. */

import type { AnyDb, Ddl } from "./ddl";

const TABLE = "day_moments";

export async function up(db: AnyDb, { id }: Ddl): Promise<void> {
  await db.schema
    .createTable(TABLE)
    .addColumn("id", "integer", id)
    .addColumn("event_id", "integer", (column) => column.notNull().references("events.id").onDelete("cascade"))
    .addColumn("time", "text", (column) => column.notNull())
    .addColumn("title", "text", (column) => column.notNull())
    .addColumn("place", "text")
    .addColumn("assignee", "text")
    .addColumn("details", "text")
    .execute();
  await db.schema.createIndex(`ix_${TABLE}_event_id`).on(TABLE).column("event_id").execute();
  await db.schema.alterTable("tasks").addColumn("due_time", "text").execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable("tasks").dropColumn("due_time").execute();
  await db.schema.dropTable(TABLE).execute();
}
