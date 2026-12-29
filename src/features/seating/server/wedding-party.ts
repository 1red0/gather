import type { TableRow } from "@/server/db/tables/seating";
import { HttpError } from "@/server/http";

import { countSeated, type Executor } from "./table-summary";

/** The couple and godparents: they always sit at the wedding party table. */
const WEDDING_PARTY_GUESTS = ["bride", "groom", "godparent"] as const;

/** The couple and godparents not yet seated at `tableId`, with the seats they need there. */
export async function weddingPartyGuests(db: Executor, tableId: number | null) {
  let query = db
    .selectFrom("guests")
    .select(["id", "table_id", "children_count"])
    .where("guest_type", "in", WEDDING_PARTY_GUESTS);
  if (tableId !== null) query = query.where((eb) => eb.or([eb("table_id", "is", null), eb("table_id", "!=", tableId)]));
  const guests = await query.execute();
  return {
    refs: guests.map((guest) => ({ table: "guests" as const, id: guest.id })),
    seats: guests.reduce((sum, guest) => sum + 1 + guest.children_count, 0),
  };
}

/** Seats the couple and godparents at the wedding party table, refusing when they don't fit. */
export async function seatWeddingParty(
  db: Executor,
  table: TableRow,
  guestIds: number[],
  seats: number,
): Promise<void> {
  if (guestIds.length === 0) return;
  const needed = seats + (await countSeated(db, table.id));
  if (needed > table.capacity) {
    throw new HttpError(409, `The wedding party table needs at least ${needed} seats for the couple and godparents`);
  }
  await db.updateTable("guests").set({ table_id: table.id }).where("id", "in", guestIds).execute();
}
