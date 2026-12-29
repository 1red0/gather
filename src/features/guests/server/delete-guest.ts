import { currentEventId } from "@/server/actor";
import { snapshot } from "@/server/audit/snapshots";
import type { DB } from "@/server/db";
import { forgetGoneGuests } from "@/server/db/forget-guests";

import { guestRefs, recordGuestChange } from "./guest-history";
import { findLinkedGuest, getGuest, setOnGuests } from "./guest-store";

/** Deletes a guest together with their linked partner, for good: the history forgets them too. */
export async function deleteGuest(db: DB, guestId: number): Promise<{ ok: true }> {
  await db.transaction().execute(async (trx) => {
    const guest = await getGuest(trx, guestId);
    const linked = await findLinkedGuest(trx, guest);
    const ids = linked ? [guest.id, linked.id] : [guest.id];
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
    const summary = `Deleted guest ${guest.name}${linked ? ` and plus-one ${linked.name}` : ""}`;
    await recordGuestChange(trx, { action: "delete", entityId: guest.id, summary, before });
    await forgetGoneGuests(trx, currentEventId());
  });
  return { ok: true };
}
