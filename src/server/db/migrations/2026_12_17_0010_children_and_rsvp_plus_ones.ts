/**
 * Guests may be allowed to bring children (who take seats but are not on
 * the list) or a plus-one they name themselves on their RSVP link.
 */

import type { AnyDb, Ddl } from "./ddl";

export async function up(db: AnyDb, { booleanType, no }: Ddl): Promise<void> {
  for (const column of ["children_allowed", "plus_one_allowed", "added_by_rsvp"]) {
    await db.schema
      .alterTable("guests")
      .addColumn(column, booleanType, (col) => col.notNull().defaultTo(no))
      .execute();
  }
  await db.schema
    .alterTable("guests")
    .addColumn("children_count", "integer", (col) => col.notNull().defaultTo(0))
    .execute();
  await db.schema.alterTable("venues").addColumn("price_menu_child", "double precision").execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable("venues").dropColumn("price_menu_child").execute();
  for (const column of ["children_count", "added_by_rsvp", "plus_one_allowed", "children_allowed"]) {
    await db.schema.alterTable("guests").dropColumn(column).execute();
  }
}
