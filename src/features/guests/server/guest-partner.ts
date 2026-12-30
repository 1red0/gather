import { refuse } from "@/shared/errors";
import { ensureWeddingPartyTable } from "@/features/seating/server/tables";
import type { DB } from "@/server/db";
import { isCoupleType, oppositeCoupleType, requiresConfirmedRsvp, type RsvpStatus } from "@/shared/domain/enums";
import type { GuestPartnerAssignment } from "@/shared/domain/schemas/guests";

import { insertPlusOne, linkGuests } from "./create-guest";
import { ensureChildrenFit } from "./guest-children";
import { changeSeated, recordGuestChange, snapshotPair } from "./guest-history";
import type { Guest } from "./guest-model";
import { answersFrom } from "./guest-pair";
import {
  ensureUniqueCoupleType,
  findGuest,
  findPartnerOwner,
  getGuest,
  getWeddingPartyTableId,
  leaveRsvpGroups,
  saveGuest,
  setOnGuests,
  type Executor,
} from "./guest-store";

/** Makes the wedding party's table when one of these two sits there. */
async function ensureTableFor(trx: Executor, ids: Array<number | null>): Promise<void> {
  for (const id of ids) {
    const guest = id === null ? null : await findGuest(trx, id);
    if (guest && requiresConfirmedRsvp(guest.guest_type)) await ensureWeddingPartyTable(trx, 1);
  }
}

/** Refuses a pair when either is in one already, or the bride or groom would get anyone else. */
async function checkPair(trx: Executor, guest: Guest, partner: Guest): Promise<void> {
  if (guest.partner_id !== null) throw refuse(409, "hasPlusOne");
  if (await findPartnerOwner(trx, guest.id)) throw refuse(409, "isPlusOne");
  if (partner.partner_id !== null || partner.plus_one || (await findPartnerOwner(trx, partner.id)))
    throw refuse(409, "alreadyPaired");

  if (isCoupleType(guest.guest_type)) {
    const expected = oppositeCoupleType(guest.guest_type);
    if (partner.guest_type !== expected) throw refuse(422, "couplePairOnly");
    await ensureUniqueCoupleType(trx, guest.guest_type, guest.id);
    await ensureUniqueCoupleType(trx, expected, partner.id);
  } else if (isCoupleType(partner.guest_type)) throw refuse(422, "couplePairOnly");
  ensureChildrenFit(guest.children_count + partner.children_count);
}

/** Links the two with the answer they keep; whoever takes it over from the other counts as having replied when they did. */
async function linkWithAnswer(trx: Executor, guest: Guest, partner: Guest, kept?: RsvpStatus): Promise<void> {
  if ([guest, partner].some(({ guest_type }) => requiresConfirmedRsvp(guest_type)))
    return linkGuests(trx, guest, partner, { partyTableId: await getWeddingPartyTableId(trx) });
  await linkGuests(trx, guest, partner, { kept });
  const { rsvp_status, rsvp_responded_at } = answersFrom(guest, partner, kept);
  const changed = [guest, partner].filter((one) => one.rsvp_status !== rsvp_status).map(({ id }) => id);
  await setOnGuests(trx, changed, { rsvp_responded_at });
}

/** Pairs a guest with somebody on the list or with a new plus-one. */
export async function assignGuestPartner(
  db: DB,
  guestId: number,
  { partner_guest_id: partnerId, new_partner: newPartner, rsvp_status: kept }: GuestPartnerAssignment,
): Promise<Guest> {
  return changeSeated(db, async (trx) => {
    await ensureTableFor(trx, [guestId, partnerId]);
    const before = await snapshotPair(trx, guestId, [partnerId]);
    const found = await getGuest(trx, guestId);
    const atPartyTable = async (one: Guest) =>
      requiresConfirmedRsvp(one.guest_type) ? { ...one, table_id: await getWeddingPartyTableId(trx) } : one;
    const guest = await atPartyTable(found);
    const partner = newPartner
      ? await insertPlusOne(trx, guest, newPartner)
      : await getGuest(trx, partnerId ?? guestId, "plusOneNotFound");

    if (guest.id === partner.id) throw refuse(422, "notOwnPlusOne");
    if (guest.partner_id === partner.id && partner.partner_id === guest.id) return guest;
    await checkPair(trx, guest, partner);

    await linkWithAnswer(trx, guest, partner, kept);
    // Paired by hand: neither stays on a link they answered on apart from a former pair.
    await leaveRsvpGroups(trx, [guest.id, partner.id]);
    const summary = `Paired ${guest.name} with ${partner.name}`;
    await recordGuestChange(trx, { action: "update", entityId: guest.id, summary, before }, [partner.id]);
    return getGuest(trx, guest.id);
  });
}

/** Unlinks a guest and their plus-one. `alongside` is what else changes with it, as one change in the history. */
export async function separatePair(trx: Executor, guestId: number, alongside?: () => Promise<void>): Promise<void> {
  const before = await snapshotPair(trx, guestId);
  const guest = await getGuest(trx, guestId);
  if (isCoupleType(guest.guest_type)) throw refuse(409, "coupleStaysPaired");
  const holder = guest.partner_id === null ? ((await findPartnerOwner(trx, guest.id)) ?? guest) : guest;
  await saveGuest(trx, { ...holder, partner_id: null, plus_one: false });
  // Once unlinked, a plus-one named on an RSVP link is an ordinary guest.
  // Nor does either stay on a link they answered on apart from a former pair.
  const ids = before.map(({ id }) => id);
  await setOnGuests(trx, ids, { added_by_rsvp: 0 });
  await leaveRsvpGroups(trx, ids);
  await alongside?.();
  const summary = `Unpaired ${guest.name} from their plus-one`;
  await recordGuestChange(trx, { action: "update", entityId: guest.id, summary, before });
}

export async function removeGuestPartner(db: DB, guestId: number): Promise<{ ok: true }> {
  await db.transaction().execute((trx) => separatePair(trx, guestId));
  return { ok: true };
}
