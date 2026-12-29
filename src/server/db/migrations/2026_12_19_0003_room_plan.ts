/**
 * The room plan: where each table stands in the room (metres from the
 * room's top-left corner, to the table's centre), how it is turned and
 * whether it is round or long. The room's size and the things in it
 * (dance floor, stage, bar…) get their own tables.
 */

import type { AnyDb, Ddl } from "./ddl";

export async function up(db: AnyDb, { id }: Ddl): Promise<void> {
  await db.schema.alterTable("tables").addColumn("plan_x", "double precision").execute();
  await db.schema.alterTable("tables").addColumn("plan_y", "double precision").execute();
  await db.schema.alterTable("tables").addColumn("plan_rotation", "integer").execute();
  await db.schema.alterTable("tables").addColumn("plan_shape", "text").execute();

  await db.schema
    .createTable("room_plan")
    .addColumn("id", "integer", id)
    .addColumn("width", "double precision", (col) => col.notNull())
    .addColumn("length", "double precision", (col) => col.notNull())
    .execute();

  await db.schema
    .createTable("room_features")
    .addColumn("id", "integer", id)
    .addColumn("kind", "text", (col) => col.notNull())
    .addColumn("label", "text")
    .addColumn("x", "double precision", (col) => col.notNull())
    .addColumn("y", "double precision", (col) => col.notNull())
    .addColumn("width", "double precision", (col) => col.notNull())
    .addColumn("length", "double precision", (col) => col.notNull())
    .addColumn("rotation", "integer", (col) => col.notNull().defaultTo(0))
    .execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.dropTable("room_features").ifExists().execute();
  await db.schema.dropTable("room_plan").ifExists().execute();
  for (const column of ["plan_shape", "plan_rotation", "plan_y", "plan_x"]) {
    await db.schema.alterTable("tables").dropColumn(column).execute();
  }
}
