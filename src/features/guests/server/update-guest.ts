import { refuse } from "@/shared/errors";
import { ensureWeddingPartyTable } from "@/features/seating/server/tables";
import { getTable, tableExists } from "@/features/seating/server/table-summary";
import type { DB } from "@/server/db";
import { isCoupleType, oppositeCoupleType, requiresConfirmedRsvp } from "@/shared/domain/enums";
import type { Gift } from "@/shared/domain/gifts";
import type { GuestUpdate } from "@/shared/domain/schemas/guests";

import { changedChildMenus, ensureChildrenFit } from "./guest-children";
import { changeSeated, recordGuestChange, snapshotPair } from "./guest-history";
import type { Guest } from "./guest-model";
import { applyRsvp } from "./guest-rsvp";
import {
  ensureUniqueCoupleType,
  findLinkedGuest,
  getGuest,
  getWeddingPartyTableId,
  saveGuest,
  type Executor,
} from "./guest-store";

/** A guest being changed, with whoever is linked to them. Fields left out of the update stay as they are. */
interface Change {
  guest: Guest;
  linked: Guest | null;
  update: GuestUpdate;
  target: Pick<Guest, "guest_type" | "guest_side">;
}

/** A godparent becoming an ordinary guest: their yes and their seat came with the role, and go with it. */
const leavesParty = ({ guest, target }: Pick<Change, "guest" | "target">): boolean =>
  requiresConfirmedRsvp(guest.guest_type) && !requiresConfirmedRsvp(target.guest_type);

const isGiven = (update: GuestUpdate, field: keyof GuestUpdate): boolean => update[field] !== undefined;

const NEVER_NULL = ["name", "guest_type", "guest_side", "menu_type"] as const;

/** Only the bride and groom have no side; they stay a pair, and stay who they are. */
async function checkRole(trx: Executor, { guest, linked, target }: Change): Promise<void> {
  const { guest_type: type, guest_side: side } = target;
  if (isCoupleType(guest.guest_type) && type !== guest.guest_type) throw refuse(409, "coupleRolesStay");
  if (!isCoupleType(type)) {
    if (side === "none") throw refuse(422, "noSideForCouple");
    return;
  }
  if (side !== "none") throw refuse(422, "coupleHasNoSide");
  if (!linked) throw refuse(409, "pairCoupleFirst");
  const expected = oppositeCoupleType(type);
  if (linked.guest_type !== expected) throw refuse(409, "coupleStaysTogether");
  await ensureUniqueCoupleType(trx, type, guest.id);
  await ensureUniqueCoupleType(trx, expected, linked.id);
}

/** Where they sit. The couple and godparents stay at the wedding party's table; `madeTable`: it was only just made. */
async function tableAfter(trx: Executor, change: Change, madeTable: boolean) {
  const { guest, update, target } = change;
  if (!requiresConfirmedRsvp(target.guest_type))
    return update.table_id === undefined && !leavesParty(change) ? guest.table_id : (update.table_id ?? null);
  const partyTable = await getWeddingPartyTableId(trx);
  // The form sends no table when there was none to show.
  const isAllowed = [undefined, partyTable, ...(madeTable ? [null] : [])].includes(update.table_id);
  if (!isAllowed) throw refuse(422, "weddingPartyOnly");
  return partyTable;
}

function giftAfter({ guest, linked, update }: Change, field: keyof Gift): number | null {
  const gift = update[field];
  if (gift === undefined || gift === guest[field]) return guest[field];
  if (isCoupleType(guest.guest_type)) throw refuse(422, "coupleGivesNoGift");
  const isPlusOne = linked !== null && guest.partner_id === null;
  if (gift !== null && isPlusOne) throw refuse(422, "giftOnWhoInvites");
  return gift;
}

function childrenAfter({ guest, linked, update }: Change) {
  const children =
    changedChildMenus(guest.children_menus, update.children_count, update.children_menus) ?? guest.children_menus;
  // Only more children are refused: a pair entered before the limit was shared can still be saved or lowered.
  if (children.length > guest.children_count) ensureChildrenFit(children.length + (linked?.children_count ?? 0));
  return { children_count: children.length, children_menus: children };
}

function guestAfter(change: Change, table_id: number | null): Guest {
  const { guest, update, target } = change;
  return {
    ...guest,
    ...target,
    ...childrenAfter(change),
    name: update.name ?? guest.name,
    phone: update.phone === undefined ? guest.phone : update.phone,
    menu_type: update.menu_type ?? guest.menu_type,
    gift_amount: giftAfter(change, "gift_amount"),
    gift_amount_eur: giftAfter(change, "gift_amount_eur"),
    attends_church: update.attends_church ?? guest.attends_church,
    attends_city_hall: update.attends_city_hall ?? guest.attends_city_hall,
    diet: update.diet === undefined ? guest.diet : update.diet,
    notes: update.notes === undefined ? guest.notes : update.notes,
    rsvp_status: requiresConfirmedRsvp(target.guest_type) ? "yes" : guest.rsvp_status,
    table_id,
  };
}

/** What the linked guest takes over: the ceremonies, the table, the type and the side, each when it was changed. */
function followed(linked: Guest, change: Change, guest: Guest): Guest {
  const { update } = change;
  const ceremoniesChanged = isGiven(update, "attends_church") || isGiven(update, "attends_city_hall");
  const ceremonies = ceremoniesChanged && {
    attends_church: guest.attends_church,
    attends_city_hall: guest.attends_city_hall,
  };
  if (isCoupleType(guest.guest_type)) return { ...linked, ...ceremonies, rsvp_status: "yes", table_id: guest.table_id };
  const wasMoved = (["table_id", "guest_type", "guest_side"] as const).some((field) => isGiven(update, field));
  if (guest.guest_type === "godparent" && wasMoved) {
    const { guest_type, guest_side, table_id } = guest;
    return { ...linked, ...ceremonies, guest_type, guest_side, table_id, rsvp_status: "yes" };
  }
  return {
    ...linked,
    ...ceremonies,
    ...((isGiven(update, "table_id") || leavesParty(change)) && { table_id: guest.table_id }),
    ...(isGiven(update, "guest_type") && { guest_type: guest.guest_type }),
    ...(isGiven(update, "guest_side") && { guest_side: guest.guest_side }),
  };
}

async function summaryOf(trx: Executor, { linked, update }: Change, guest: Guest): Promise<string> {
  const isOnlySeating = (Object.keys(update) as Array<keyof GuestUpdate>).every(
    (field) => field === "table_id" || !isGiven(update, field),
  );
  if (!isOnlySeating) return `Edited guest ${guest.name}`;
  if (guest.table_id === null) return `Removed ${guest.name} from their table`;
  const { table_number } = await getTable(trx, guest.table_id);
  return `Seated ${guest.name}${linked ? ` and ${linked.name}` : ""} at table ${table_number}`;
}

/** Reads who is changed, and refuses what can't be. */
async function readChange(trx: Executor, guestId: number, update: GuestUpdate): Promise<Change> {
  if (NEVER_NULL.some((field) => update[field] === null)) throw refuse(422, "guestFieldsNeeded");
  if (update.table_id != null && !(await tableExists(trx, update.table_id))) throw refuse(422, "noSuchTable");
  const guest = await getGuest(trx, guestId);
  const { guest_type, guest_side } = guest;
  const change: Change = {
    guest,
    linked: await findLinkedGuest(trx, guest),
    update,
    target: { guest_type: update.guest_type ?? guest_type, guest_side: update.guest_side ?? guest_side },
  };
  await checkRole(trx, change);
  // The form asked for an answer when the guest was still a godparent.
  if (update.rsvp_status !== undefined && !leavesParty(change)) throw refuse(409, "answerChangedSince");
  return change;
}

/** Changes a guest, and with them whoever is linked to them; says what to write about it in the history. */
export async function applyUpdate(
  trx: Executor,
  guestId: number,
  update: GuestUpdate,
  madeTable = false,
): Promise<() => Promise<string>> {
  const change = await readChange(trx, guestId, update);
  const after = guestAfter(change, await tableAfter(trx, change, madeTable));
  await saveGuest(trx, after);
  if (change.linked) await saveGuest(trx, followed(change.linked, change, after));
  if (leavesParty(change)) await applyRsvp(trx, after, update.rsvp_status ?? "pending");
  return () => summaryOf(trx, change, after);
}

export async function updateGuest(db: DB, guestId: number, update: GuestUpdate): Promise<Guest> {
  return changeSeated(db, async (trx) => {
    const { guest_type } = await getGuest(trx, guestId);
    const madeTable = requiresConfirmedRsvp(update.guest_type ?? guest_type) && (await ensureWeddingPartyTable(trx));
    const before = await snapshotPair(trx, guestId);
    const summarize = await applyUpdate(trx, guestId, update, madeTable);
    const summary = await summarize();
    await recordGuestChange(trx, { action: "update", entityId: guestId, summary, before });
    return getGuest(trx, guestId);
  });
}
