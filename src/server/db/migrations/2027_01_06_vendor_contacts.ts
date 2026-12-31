/** Who a vendor or shop is and how to reach them: photo + video had a phone and an email already, the others nothing. */

import type { AnyDb } from "./ddl";

const CONTACTS = ["vendor_name", "contact_phone", "contact_email"];
const ADDED: Record<string, string[]> = {
  attires: CONTACTS,
  decorations: CONTACTS,
  entertainments: CONTACTS,
  other_expenses: CONTACTS,
  photo_videos: ["vendor_name"],
};

export async function up(db: AnyDb): Promise<void> {
  for (const [table, columns] of Object.entries(ADDED))
    for (const column of columns) await db.schema.alterTable(table).addColumn(column, "text").execute();
}

export async function down(db: AnyDb): Promise<void> {
  for (const [table, columns] of Object.entries(ADDED))
    for (const column of columns) await db.schema.alterTable(table).dropColumn(column).execute();
}
