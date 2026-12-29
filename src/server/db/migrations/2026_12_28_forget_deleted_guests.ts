/**
 * Guests deleted before the history learned to forget them. There is no way back from this one.
 */

import { forgetGoneGuests } from "../forget-guests";
import type { AnyDb } from "./ddl";

export async function up(db: AnyDb): Promise<void> {
  const events: Array<{ id: number }> = await db.selectFrom("events").select("id").execute();
  for (const event of events) await forgetGoneGuests(db, event.id);
}
