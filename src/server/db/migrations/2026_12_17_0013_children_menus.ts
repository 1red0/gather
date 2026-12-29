/**
 * Each child gets a menu: the children's menu, standard or vegetarian
 * (a JSON list, one entry per child). Children counted so far get the children's menu.
 */

import type { AnyDb } from "./ddl";

export async function up(db: AnyDb): Promise<void> {
  await db.schema.alterTable("guests").addColumn("children_menus", "text").execute();
  const rows = await db.selectFrom("guests").select(["id", "children_count"]).where("children_count", ">", 0).execute();
  for (const row of rows) {
    const menus = JSON.stringify(Array.from({ length: Number(row.children_count) }, () => "child"));
    await db.updateTable("guests").set({ children_menus: menus }).where("id", "=", row.id).execute();
  }
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable("guests").dropColumn("children_menus").execute();
}
