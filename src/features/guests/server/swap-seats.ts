import { refuse } from "@/shared/errors";
import type { DB } from "@/server/db";
import { requiresConfirmedRsvp } from "@/shared/domain/enums";

import { changeSeated, recordGuestChange, snapshotPair } from "./guest-history";
import type { Guest } from "./guest-model";
import { findLinkedGuest, getGuest, setOnGuests, type Executor } from "./guest-store";

/** The guest and who comes with them, all to this table. */
async function seatPair(trx: Executor, guest: Guest, table_id: number | null): Promise<void> {
  const linked = await findLinkedGuest(trx, guest);
  await setOnGuests(trx, linked ? [guest.id, linked.id] : [guest.id], { table_id });
}

/** Two guests change tables, each with who comes with them, as one change: neither table needs a free chair first. */
export async function swapSeats(db: DB, guestId: number, otherId: number): Promise<Guest> {
  return changeSeated(db, async (trx) => {
    const guest = await getGuest(trx, guestId);
    const other = await getGuest(trx, otherId);
    if ([guest, other].some(({ guest_type }) => requiresConfirmedRsvp(guest_type)))
      throw refuse(422, "weddingPartyOnly");
    // A guest and their plus-one share a table as well.
    if (guest.table_id === other.table_id) return guest;

    const before = [...(await snapshotPair(trx, guest.id)), ...(await snapshotPair(trx, other.id))];
    await seatPair(trx, guest, other.table_id);
    await seatPair(trx, other, guest.table_id);
    const summary = `Swapped the seats of ${guest.name} and ${other.name}`;
    await recordGuestChange(trx, { action: "update", entityId: guest.id, summary, before });
    return getGuest(trx, guest.id);
  });
}
