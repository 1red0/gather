import { currentEventId } from "@/server/actor";
import { snapshot } from "@/server/audit/snapshots";
import type { DB } from "@/server/db";
import { forgetGoneGuests } from "@/server/db/forget-guests";

import { guestRefs, recordGuestChange } from "./guest-history";
import type { Guest } from "./guest-model";
import { separatePair } from "./guest-partner";
import { findLinkedGuest, getGuest, setOnGuests, type Executor } from "./guest-store";

/**
 * Separates a pair before one of them is deleted. Whoever stays takes over
 * what the two had together on the other's row: the RSVP link and the gift.
 */
export async function leavePlusOne(trx: Executor, guest: Guest): Promise<void> {
  const linked = await findLinkedGuest(trx, guest);
  if (!linked) return;
  await separatePair(trx, guest.id, async () => {
    // First off the one who goes: no two guests hold the same link.
    await setOnGuests(trx, [guest.id], { rsvp_token: null });
    await setOnGuests(trx, [linked.id], {
      rsvp_token: linked.rsvp_token ?? guest.rsvp_token,
      gift_amount: linked.gift_amount ?? guest.gift_amount,
      gift_amount_eur: linked.gift_amount_eur ?? guest.gift_amount_eur,
    });
  });
}

/** Takes these guests off the list and out of the history, as one change. No link may be left to anyone who stays. */
export async function erase(trx: Executor, ids: number[], entityId: number | null, summary: string): Promise<void> {
  // Whoever answered apart on a link one of them held is no longer on it.
  const grouped = await trx
    .selectFrom("guests")
    .select("id")
    .where("rsvp_group_id", "in", ids)
    .where("id", "not in", ids)
    .execute();
  const groupedIds = grouped.map(({ id }) => id);
  const before = await snapshot(trx, guestRefs([...ids, ...groupedIds]));
  await setOnGuests(trx, groupedIds, { rsvp_group_id: null });
  // Unlink first so the rows can go in any order on every database.
  await setOnGuests(trx, ids, { partner_id: null });
  await trx.deleteFrom("guests").where("id", "in", ids).execute();
  await recordGuestChange(trx, { action: "delete", entityId, summary, before });
  await forgetGoneGuests(trx, currentEventId());
}

/**
 * Deletes a guest for good: the history forgets them too. Their linked partner
 * goes along, unless the couple keeps them on the list (`keepPlusOne`).
 */
export async function deleteGuest(db: DB, guestId: number, keepPlusOne = false): Promise<{ ok: true }> {
  await db.transaction().execute(async (trx) => {
    if (keepPlusOne) await leavePlusOne(trx, await getGuest(trx, guestId));
    const guest = await getGuest(trx, guestId);
    const linked = await findLinkedGuest(trx, guest);
    const ids = linked ? [guest.id, linked.id] : [guest.id];
    const summary = `Deleted guest ${guest.name}${linked ? ` and plus-one ${linked.name}` : ""}`;
    await erase(trx, ids, guest.id, summary);
  });
  return { ok: true };
}
