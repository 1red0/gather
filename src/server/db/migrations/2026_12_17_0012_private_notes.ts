/**
 * Private notes for the couple on guests, tables, venues and vendors
 * (tasks already have them). Never shown on RSVP links.
 */

import type { AnyDb } from "./ddl";

/** Tables that got a private notes column (tasks had one from the start). */
const NOTE_TABLES = ["guests", "tables", "venues", "attires", "decorations", "entertainments", "photo_videos"] as const;

export async function up(db: AnyDb): Promise<void> {
  for (const table of NOTE_TABLES) {
    await db.schema.alterTable(table).addColumn("notes", "text").execute();
  }
}

export async function down(db: AnyDb): Promise<void> {
  for (const table of NOTE_TABLES) {
    await db.schema.alterTable(table).dropColumn("notes").execute();
  }
}
