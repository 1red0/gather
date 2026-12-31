import type { DB } from "@/server/db";
import { NO_GIFT } from "@/shared/domain/gifts";
import type { GuestImport } from "@/shared/domain/schemas/guest-import";

import { addWithPlusOne } from "./create-guest";
import { changeSeated, recordGuestChange } from "./guest-history";

/** Adds a whole list of guests, all of them or none, as one change that Undo takes back at once. */
export async function importGuests(
  db: DB,
  { guests }: GuestImport,
): Promise<{ added: number; change_id: number | null }> {
  return changeSeated(db, async (trx) => {
    const ids: number[] = [];
    for (const values of guests) {
      const { guest, plusOne } = await addWithPlusOne(trx, {
        ...values,
        plus_one: values.partner !== null,
        partner_id: null,
        table_id: null,
        ...NO_GIFT,
      });
      ids.push(guest.id, ...(plusOne ? [plusOne.id] : []));
    }
    const summary = `Imported ${ids.length} ${ids.length === 1 ? "guest" : "guests"}`;
    const change_id = await recordGuestChange(trx, { action: "create", entityId: null, summary, before: [] }, ids);
    return { added: ids.length, change_id };
  });
}
