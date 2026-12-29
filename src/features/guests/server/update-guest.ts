import { ensureWeddingPartyTable } from "@/features/seating/server/tables";
import { getTable, tableExists } from "@/features/seating/server/table-summary";
import type { DB } from "@/server/db";
import { HttpError } from "@/server/http";
import { isCoupleType, oppositeCoupleType, requiresConfirmedRsvp } from "@/shared/domain/enums";
import type { GuestUpdate } from "@/shared/domain/schemas/guests";

import { changedChildMenus, ensureChildrenFit } from "./guest-children";
import { recordGuestChange, snapshotPair } from "./guest-history";
import type { Guest } from "./guest-model";
import { COUPLE_GIFT, PLUS_ONE_GIFT } from "./guest-pair";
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

const isGiven = (update: GuestUpdate, field: keyof GuestUpdate): boolean => update[field] !== undefined;

const NEVER_NULL = ["name", "guest_type", "guest_side", "menu_type"] as const;

/** Only the bride and groom have no side; they stay a pair, and stay who they are. */
async function checkRole(trx: Executor, { guest, linked, target }: Change): Promise<void> {
  const { guest_type: type, guest_side: side } = target;
  if (isCoupleType(guest.guest_type) && type !== guest.guest_type)
    throw new HttpError(409, "The bride and groom roles cannot be changed after pairing");
  if (!isCoupleType(type)) {
    if (side === "none") throw new HttpError(422, "No side is reserved for bride and groom guests");
    return;
  }
  if (side !== "none") throw new HttpError(422, "Bride and groom guests must have no side");
  if (!linked) throw new HttpError(409, "Pair the bride and groom before assigning a couple role");
  const expected = oppositeCoupleType(type);
  if (linked.guest_type !== expected)
    throw new HttpError(409, "The bride and groom must remain paired with each other");
  await ensureUniqueCoupleType(trx, type, guest.id);
  await ensureUniqueCoupleType(trx, expected, linked.id);
}

/** Where they sit. The couple and godparents stay at the wedding party's table; `madeTable`: it was only just made. */
async function tableAfter(trx: Executor, { guest, update, target }: Change, madeTable: boolean) {
  if (!requiresConfirmedRsvp(target.guest_type))
    return update.table_id === undefined ? guest.table_id : update.table_id;
  const partyTable = await getWeddingPartyTableId(trx);
  // The form sends no table when there was none to show.
  const isAllowed = [undefined, partyTable, ...(madeTable ? [null] : [])].includes(update.table_id);
  if (!isAllowed) throw new HttpError(422, "Bride, groom, and godparents must use the Wedding Party table");
  return partyTable;
}

function giftAfter({ guest, linked, update }: Change): number | null {
  const gift = update.gift_amount;
  if (gift === undefined || gift === guest.gift_amount) return guest.gift_amount;
  if (isCoupleType(guest.guest_type)) throw new HttpError(422, COUPLE_GIFT);
  const isPlusOne = linked !== null && guest.partner_id === null;
  if (gift !== null && isPlusOne) throw new HttpError(422, PLUS_ONE_GIFT);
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
    gift_amount: giftAfter(change),
    attends_church: update.attends_church ?? guest.attends_church,
    attends_city_hall: update.attends_city_hall ?? guest.attends_city_hall,
    notes: update.notes === undefined ? guest.notes : update.notes,
    rsvp_status: requiresConfirmedRsvp(target.guest_type) ? "yes" : guest.rsvp_status,
    table_id,
  };
}

/** What the linked guest takes over: the ceremonies, the table, the type and the side, each when it was changed. */
function followed(linked: Guest, { update }: Pick<Change, "update">, guest: Guest): Guest {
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
    ...(isGiven(update, "table_id") && { table_id: guest.table_id }),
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

export async function updateGuest(db: DB, guestId: number, update: GuestUpdate): Promise<Guest> {
  return db.transaction().execute(async (trx) => {
    const { guest_type } = await getGuest(trx, guestId);
    const madeTable = requiresConfirmedRsvp(update.guest_type ?? guest_type) && (await ensureWeddingPartyTable(trx));
    const before = await snapshotPair(trx, guestId);
    if (NEVER_NULL.some((field) => update[field] === null)) throw new HttpError(422, "Guest fields cannot be null");
    if (update.table_id != null && !(await tableExists(trx, update.table_id)))
      throw new HttpError(422, "Selected table does not exist");

    const guest = await getGuest(trx, guestId);
    const change: Change = {
      guest,
      linked: await findLinkedGuest(trx, guest),
      update,
      target: {
        guest_type: update.guest_type ?? guest.guest_type,
        guest_side: update.guest_side ?? guest.guest_side,
      },
    };
    await checkRole(trx, change);
    const after = guestAfter(change, await tableAfter(trx, change, madeTable));
    await saveGuest(trx, after);
    if (change.linked) await saveGuest(trx, followed(change.linked, change, after));

    const summary = await summaryOf(trx, change, after);
    await recordGuestChange(trx, { action: "update", entityId: guest.id, summary, before });
    return getGuest(trx, guest.id);
  });
}
