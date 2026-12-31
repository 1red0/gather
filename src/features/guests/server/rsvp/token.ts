import { randomBytes } from "node:crypto";

import type { DB } from "@/server/db";
import { requiresConfirmedRsvp } from "@/shared/domain/enums";
import { refuse } from "@/shared/errors";

import type { Guest } from "../guest-model";
import { findGuest, findLinkedGuest, getGuest, setOnGuests, type Executor } from "../guest-store";
import { findInvitation } from "./invited";

/** Someone who answered apart from their pair stays on that pair's link, as long as it still opens. */
async function tokenOfGroup(trx: Executor, guests: Guest[]): Promise<string | null> {
  for (const { rsvp_group_id: holderId } of guests) {
    const token = holderId === null ? null : (await findGuest(trx, holderId))?.rsvp_token;
    if (token && (await findInvitation(trx, token))) return token;
  }
  return null;
}

/** Returns the invitation's link token, creating one if needed. */
export async function ensureRsvpToken(db: DB, guestId: number): Promise<{ token: string }> {
  return db.transaction().execute(async (trx) => {
    const guest = await getGuest(trx, guestId);
    // They always attend and know the plan; a link would only ask them again.
    if (requiresConfirmedRsvp(guest.guest_type)) throw refuse(422, "noRsvpLink");
    const linked = await findLinkedGuest(trx, guest);
    const known =
      guest.rsvp_token ?? linked?.rsvp_token ?? (await tokenOfGroup(trx, linked ? [guest, linked] : [guest]));
    if (known) return { token: known };
    // The guest who brought the plus-one holds the link for both.
    const holder = linked && guest.partner_id === null ? linked : guest;
    const token = randomBytes(16).toString("base64url");
    await setOnGuests(trx, [holder.id], { rsvp_token: token });
    return { token };
  });
}

/** Notes that the couple sent this guest their link; whoever shares it has it too. */
export async function markRsvpSent(db: DB, guestId: number): Promise<{ ok: true }> {
  await db.transaction().execute(async (trx) => {
    const guest = await getGuest(trx, guestId);
    const linked = await findLinkedGuest(trx, guest);
    await setOnGuests(trx, linked ? [guest.id, linked.id] : [guest.id], { rsvp_sent: 1 });
  });
  return { ok: true };
}
