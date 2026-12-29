/**
 * Children only get children's menus now (standard or vegetarian): a child
 * who had the adults' standard menu gets the children's standard menu.
 * Nothing to undo: which children had the adults' menu isn't kept.
 */

import type { AnyDb } from "./ddl";

/** The list written in a guest's row, or null when it isn't one. */
function readList(text: string): unknown[] | null {
  try {
    const value: unknown = JSON.parse(text);
    return Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

/** Rewrites every stored list of children's menus so it holds only "child" or "vegetarian". */
export async function up(db: AnyDb): Promise<void> {
  const stored = await db
    .selectFrom("guests")
    .select(["id", "children_menus as menus"])
    .where("children_menus", "like", "%standard%")
    .execute();
  for (const { id, menus } of stored) {
    const list = readList(String(menus));
    if (!list) continue;
    const childrenOnly = list.map((menu) => (menu === "vegetarian" ? menu : "child"));
    await db
      .updateTable("guests")
      .set({ children_menus: JSON.stringify(childrenOnly) })
      .where("id", "=", id)
      .execute();
  }
}
