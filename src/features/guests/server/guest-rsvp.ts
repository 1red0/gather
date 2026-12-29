import { ensureWeddingPartyTable } from "@/features/seating/server/tables";
import type { DB } from "@/server/db";
import { HttpError } from "@/server/http";
import {
  CEREMONIES,
  CEREMONY_ANSWER_COLUMN,
  requiresConfirmedRsvp,
  type Ceremony,
  type CeremonyAnswer,
  type RsvpStatus,
} from "@/shared/domain/enums";

import { recordGuestChange, snapshotPair } from "./guest-history";
import { attends, type Guest } from "./guest-model";
import {
  findLinkedGuest,
  getGuest,
  getWeddingPartyTableId,
  saveGuest,
  setOnGuests,
  type Executor,
} from "./guest-store";

/** Sets what these guests answered for a ceremony; those not invited to it are left alone. */
export const setCeremonyAnswer = (
  trx: Executor,
  guests: Guest[],
  ceremony: Ceremony,
  answer: CeremonyAnswer | null,
): Promise<void> =>
  setOnGuests(
    trx,
    guests.filter((guest) => attends(guest, ceremony)).map(({ id }) => id),
    { [CEREMONY_ANSWER_COLUMN[ceremony]]: answer },
  );

/**
 * Sets the answer of a guest and their linked partner. Only a real change
 * counts as a reply, however it arrived (RSVP link or set by hand); going back
 * to "pending" clears it.
 */
export async function applyRsvp(trx: Executor, guest: Guest, status: RsvpStatus): Promise<void> {
  const linked = await findLinkedGuest(trx, guest);
  const pair = linked ? [guest, linked] : [guest];
  if (requiresConfirmedRsvp(guest.guest_type)) {
    if (status !== "yes") throw new HttpError(422, "Bride, groom, and godparent RSVP is always yes");
    const table_id = await getWeddingPartyTableId(trx);
    for (const one of pair) await saveGuest(trx, { ...one, rsvp_status: "yes", table_id });
    return;
  }
  for (const one of pair) await saveGuest(trx, { ...one, rsvp_status: status });
  if (guest.rsvp_status === status) return;

  const isPending = status === "pending";
  await setOnGuests(
    trx,
    pair.map(({ id }) => id),
    { rsvp_responded_at: isPending ? null : Date.now() },
  );
  // The answer covers the ceremonies they are invited to as well. (An RSVP
  // link sets each ceremony's own answer right after this.)
  for (const ceremony of CEREMONIES) await setCeremonyAnswer(trx, pair, ceremony, isPending ? null : status);
}

/** Sets a guest's RSVP; their linked partner gets the same answer. */
export async function updateGuestRsvp(db: DB, guestId: number, status: RsvpStatus): Promise<Guest> {
  return db.transaction().execute(async (trx) => {
    const { guest_type } = await getGuest(trx, guestId);
    if (requiresConfirmedRsvp(guest_type)) await ensureWeddingPartyTable(trx);
    const before = await snapshotPair(trx, guestId);
    const guest = await getGuest(trx, guestId);
    await applyRsvp(trx, guest, status);
    // A message belongs to the guest's own answer: once the couple changes
    // the answer by hand it goes; the guest can leave a new one on their link.
    if (guest.rsvp_status !== status) {
      await setOnGuests(
        trx,
        before.map(({ id }) => id),
        { rsvp_message: null },
      );
    }
    const summary = `Set RSVP of ${guest.name} to ${status}`;
    await recordGuestChange(trx, { action: "update", entityId: guest.id, summary, before });
    return getGuest(trx, guest.id);
  });
}
