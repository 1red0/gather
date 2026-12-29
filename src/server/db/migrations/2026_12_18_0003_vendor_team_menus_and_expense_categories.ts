/**
 * Vendor teams (band, photographers) eat at the restaurant: their menus
 * and an optional vendor menu price. Other expenses get a category.
 * It first shipped (on a preview build, which shares the database) as
 * 0003_vendor_…, then was renamed 0004_… when another 0003 landed. Both
 * names stay, and both only add what is missing, so a database that ran
 * either one (or both) ends up the same.
 */

import type { AnyDb } from "./ddl";

/** Columns added for vendor team menus and other expense categories. */
const VENDOR_TEAM_COLUMNS = [
  { table: "entertainments", column: "team_menus_standard", type: "integer" },
  { table: "entertainments", column: "team_menus_vegetarian", type: "integer" },
  { table: "photo_videos", column: "team_menus_standard", type: "integer" },
  { table: "photo_videos", column: "team_menus_vegetarian", type: "integer" },
  { table: "venues", column: "price_menu_vendor", type: "double precision" },
  { table: "other_expenses", column: "category", type: "text" },
] as const;

async function existingColumns(db: AnyDb): Promise<Set<string>> {
  const tables = await db.introspection.getTables();
  return new Set(tables.flatMap((table) => table.columns.map((column) => `${table.name}.${column.name}`)));
}

/** Adds the vendor team menu columns and the expense category, skipping any already there. */
export async function up(db: AnyDb): Promise<void> {
  const existing = await existingColumns(db);
  for (const { table, column, type } of VENDOR_TEAM_COLUMNS) {
    if (existing.has(`${table}.${column}`)) continue;
    await db.schema
      .alterTable(table)
      .addColumn(column, type, (col) => (column === "category" ? col.notNull().defaultTo("other") : col))
      .execute();
  }
}

export async function down(db: AnyDb): Promise<void> {
  const existing = await existingColumns(db);
  for (const { table, column } of [...VENDOR_TEAM_COLUMNS].reverse()) {
    if (existing.has(`${table}.${column}`)) await db.schema.alterTable(table).dropColumn(column).execute();
  }
}
