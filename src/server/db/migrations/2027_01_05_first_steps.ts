/** Whether the couple put the list of first steps away. */

import type { AnyDb, Ddl } from "./ddl";

const event = (db: AnyDb) => db.schema.alterTable("event_details");

export async function up(db: AnyDb, { booleanType, no }: Ddl): Promise<void> {
  await event(db)
    .addColumn("first_steps_hidden", booleanType, (column) => column.notNull().defaultTo(no))
    .execute();
}

export async function down(db: AnyDb): Promise<void> {
  await event(db).dropColumn("first_steps_hidden").execute();
}
