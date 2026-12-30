/**
 * Whether a vendor or item is booked or only an offer. What was saved before
 * stays empty, which reads as booked: a value there would keep Undo from
 * taking back older changes (unchangedSince in src/server/audit/snapshots.ts).
 */

import type { AnyDb } from "./ddl";

const TABLES = ["attires", "decorations", "entertainments", "photo_videos", "other_expenses"];

export async function up(db: AnyDb): Promise<void> {
  for (const table of TABLES) await db.schema.alterTable(table).addColumn("booking_status", "text").execute();
}

export async function down(db: AnyDb): Promise<void> {
  for (const table of TABLES) await db.schema.alterTable(table).dropColumn("booking_status").execute();
}
