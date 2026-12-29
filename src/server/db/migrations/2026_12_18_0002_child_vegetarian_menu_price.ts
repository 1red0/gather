/**
 * A price for children's vegetarian menus; empty, they cost the vegetarian menu.
 */

import type { AnyDb } from "./ddl";

export async function up(db: AnyDb): Promise<void> {
  await db.schema.alterTable("venues").addColumn("price_menu_child_vegetarian", "double precision").execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable("venues").dropColumn("price_menu_child_vegetarian").execute();
}
