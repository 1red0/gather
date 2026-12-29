/**
 * Tables get a number of their own instead of showing their id: the
 * wedding party table is 1, the others follow in list order (parents,
 * then guest tables as added). The couple can change them later.
 */

import type { AnyDb } from "./ddl";

interface NumberedTable {
  id: number;
  table_type: string;
}

/** The types that come before the guest tables, in their order. */
const FIRST_TYPES = ["wedding_party", "parents"];
const rank = (type: string) => (FIRST_TYPES.includes(type) ? FIRST_TYPES.indexOf(type) : FIRST_TYPES.length);

export async function up(db: AnyDb): Promise<void> {
  await db.schema.alterTable("tables").addColumn("table_number", "integer").execute();
  const tables: NumberedTable[] = await db.selectFrom("tables").select(["id", "table_type"]).orderBy("id").execute();
  tables.sort((a, b) => rank(a.table_type) - rank(b.table_type) || a.id - b.id);
  let next = 2;
  for (const table of tables) {
    const number = table.table_type === "wedding_party" ? 1 : next++;
    await db.updateTable("tables").set({ table_number: number }).where("id", "=", table.id).execute();
  }
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable("tables").dropColumn("table_number").execute();
}
