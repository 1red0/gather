/**
 * Guest tables are no longer 8 or 10 seats: there is one "guests" type and
 * each table has 2 to 15 seats. Seats already set stay as they are. The
 * change history is rewritten too, so Undo never restores an old type.
 */

import type { AnyDb } from "./ddl";
import { renameInHistory } from "./rename-in-history";

export async function up(db: AnyDb): Promise<void> {
  await db
    .updateTable("tables")
    .set({ table_type: "guests" })
    .where("table_type", "in", ["guests_8", "guests_10"])
    .execute();
  await renameInHistory(db, ['"table_type":"guests_8"', '"table_type":"guests_10"'], '"table_type":"guests"');
}

export async function down(db: AnyDb): Promise<void> {
  await db
    .updateTable("tables")
    .set({ table_type: "guests_8" })
    .where("table_type", "=", "guests")
    .where("capacity", "<=", 8)
    .execute();
  await db.updateTable("tables").set({ table_type: "guests_10" }).where("table_type", "=", "guests").execute();
  await renameInHistory(db, ['"table_type":"guests"'], '"table_type":"guests_10"');
}
