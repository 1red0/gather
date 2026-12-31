/** What a guest can't or doesn't eat, for the restaurant. Until now it was written in the private notes. */
import type { AnyDb } from "./ddl";

export async function up(db: AnyDb): Promise<void> {
  await db.schema.alterTable("guests").addColumn("diet", "text").execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable("guests").dropColumn("diet").execute();
}
