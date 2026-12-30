import { refuse } from "@/shared/errors";
import { ensureWeddingPartyTable } from "@/features/seating/server/tables";
import type { DB } from "@/server/db";
import {
  CEREMONIES,
  CEREMONY_ANSWER_COLUMN,
  requiresConfirmedRsvp,
  type Ceremony,
  type CeremonyAnswer,
  type RsvpStatus,
} from "@/shared/domain/enums";

import type { GuestRsvpUpdate } from "@/shared/domain/schemas/guests";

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
 * to "pending" clears it. The RSVP link says itself that the answer is the guest's own.
 */
export async function applyRsvp(trx: Executor, guest: Guest, status: RsvpStatus): Promise<void> {
  const linked = await findLinkedGuest(trx, guest);
  const pair = linked ? [guest, linked] : [guest];
  if (requiresConfirmedRsvp(guest.guest_type)) {
    if (status !== "yes") throw refuse(422, "alwaysComes");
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
    { rsvp_responded_at: isPending ? null : Date.now(), rsvp_by_link: 0 },
  );
  // The answer covers the ceremonies they are invited to as well. (An RSVP
  // link sets each ceremony's own answer right after this.)
  for (const ceremony of CEREMONIES) await setCeremonyAnswer(trx, pair, ceremony, isPending ? null : status);
}

/**
 * Sets a guest's RSVP; their linked partner gets the same answer. The message
 * they left stays unless the couple said to delete it.
 */
export async function updateGuestRsvp(
  db: DB,
  guestId: number,
  { status, keep_message: keepMessage = true }: GuestRsvpUpdate,
): Promise<Guest> {
  return db.transaction().execute(async (trx) => {
    const { guest_type } = await getGuest(trx, guestId);
    if (requiresConfirmedRsvp(guest_type)) await ensureWeddingPartyTable(trx);
    const before = await snapshotPair(trx, guestId);
    const guest = await getGuest(trx, guestId);
    await applyRsvp(trx, guest, status);
    if (!keepMessage) {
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
