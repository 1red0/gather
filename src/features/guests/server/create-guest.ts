import { ensureWeddingPartyTable } from "@/features/seating/server/tables";
import { tableExists } from "@/features/seating/server/table-summary";
import type { DB } from "@/server/db";
import { HttpError } from "@/server/http";
import { isCoupleType, oppositeCoupleType, requiresConfirmedRsvp } from "@/shared/domain/enums";
import type { GuestCreate, GuestPartnerCreate } from "@/shared/domain/schemas/guests";

import { changedChildMenus } from "./guest-children";
import { recordGuestChange } from "./guest-history";
import type { Guest } from "./guest-model";
import { asPair, COUPLE_GIFT } from "./guest-pair";
import {
  ensureUniqueCoupleType,
  getGuest,
  getWeddingPartyTableId,
  insertGuest,
  saveGuest,
  type Executor,
  type NewGuest,
} from "./guest-store";

function checkNewGuest({ partner_id, guest_type, plus_one, partner, gift_amount }: GuestCreate): void {
  if (partner_id !== null) throw new HttpError(422, "partner_id is assigned automatically");
  if (!isCoupleType(guest_type)) return;
  if (!plus_one || partner === null) throw new HttpError(422, "The bride and groom must be created as a pair");
  if (gift_amount !== null) throw new HttpError(422, COUPLE_GIFT);
}

/** The table a new guest sits at. The couple and godparents get the wedding party's, made for them when there is none. */
async function tableForNew(trx: Executor, input: GuestCreate, seats: number): Promise<number | null> {
  if (requiresConfirmedRsvp(input.guest_type)) {
    await ensureWeddingPartyTable(trx, seats);
    return getWeddingPartyTableId(trx);
  }
  if (input.table_id !== null && !(await tableExists(trx, input.table_id)))
    throw new HttpError(422, "Selected table does not exist");
  return input.table_id;
}

/**
 * Adds a plus-one to the list for a guest who is on it already, like them in
 * everything but what is given. They still have to be linked.
 */
export async function insertPlusOne(
  trx: Executor,
  guest: Guest,
  partner: GuestPartnerCreate & Partial<Pick<Guest, "rsvp_status" | "added_by_rsvp">>,
): Promise<Guest> {
  const isCouple = isCoupleType(guest.guest_type);
  const guest_type = isCouple ? oppositeCoupleType(guest.guest_type) : guest.guest_type;
  await ensureUniqueCoupleType(trx, guest_type);
  return insertGuest(trx, {
    rsvp_status: guest.rsvp_status,
    ...partner,
    guest_type,
    guest_side: isCouple ? "none" : guest.guest_side,
    attends_church: guest.attends_church,
    attends_city_hall: guest.attends_city_hall,
    plus_one: false,
    table_id: guest.table_id,
  });
}

/** Links two guests, the first bringing the other, and saves both. */
export async function linkGuests(
  trx: Executor,
  guest: Guest,
  partner: Guest,
  weddingPartyTableId: number | null = null,
): Promise<void> {
  for (const one of asPair(guest, partner, weddingPartyTableId)) await saveGuest(trx, one);
}

/** What is stored of a new guest: the couple and godparents always come, to both ceremonies too. */
function newGuestValues({ partner, partner_id, children_count, children_menus, ...values }: GuestCreate): NewGuest {
  const special = requiresConfirmedRsvp(values.guest_type);
  return {
    ...values,
    children_menus: changedChildMenus([], children_count, children_menus) ?? [],
    attends_church: special || (values.attends_church ?? false),
    attends_city_hall: special || (values.attends_city_hall ?? false),
    rsvp_status: special ? "yes" : values.rsvp_status,
  };
}

export async function createGuest(db: DB, input: GuestCreate): Promise<Guest> {
  return db.transaction().execute(async (trx) => {
    checkNewGuest(input);
    await ensureUniqueCoupleType(trx, input.guest_type);
    const { partner } = input;
    if (input.plus_one !== (partner !== null))
      throw new HttpError(422, "plus_one must be true exactly when partner details are provided");

    const values = newGuestValues(input);
    const children = values.children_menus?.length ?? 0;
    const table_id = await tableForNew(trx, input, 1 + children + (partner ? 1 : 0));
    const guest = await insertGuest(trx, { ...values, table_id });
    const plusOne = partner && (await insertPlusOne(trx, guest, partner));
    if (plusOne) await linkGuests(trx, guest, plusOne, table_id);

    const summary = `Added guest ${guest.name}${plusOne ? ` with plus-one ${plusOne.name}` : ""}`;
    await recordGuestChange(trx, { action: "create", entityId: guest.id, summary, before: [] }, [
      guest.id,
      plusOne?.id,
    ]);
    return getGuest(trx, guest.id);
  });
}
