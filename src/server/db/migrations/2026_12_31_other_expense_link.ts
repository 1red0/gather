/**
 * Other expenses can have a link, such as the shop's page.
 */

import type { AnyDb } from "./ddl";

export async function up(db: AnyDb): Promise<void> {
  await db.schema.alterTable("other_expenses").addColumn("link", "text").execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable("other_expenses").dropColumn("link").execute();
}
