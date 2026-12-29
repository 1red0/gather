import { randomBytes } from "node:crypto";

import { sql, type Kysely } from "kysely";

import { currentEventId, recordChange, snapshot, type ChangeInput, type Snapshot } from "@/lib/audit";
import { forgetGoneGuests } from "@/lib/db/forget-guests";
import type { Database, DB } from "@/lib/db";
import { acrossEvents } from "@/lib/db/event-scope";
import { answerChangeDeadline } from "@/lib/domain/dates";
import {
  CEREMONY_ANSWER_COLUMN,
  CEREMONY_COLUMN,
  CEREMONIES,
  childMenusFor,
  isCoupleType,
  MAX_CHILDREN,
  oppositeCoupleType,
  requiresConfirmedRsvp,
  tooManyChildren,
  type GuestSide,
  type Ceremony,
  type CeremonyAnswer,
  type ChildMenu,
  type GuestType,
  type MenuType,
  type Palette,
  type RsvpStatus,
} from "@/lib/domain/enums";
import type {
  CeremonyGuests,
  GuestCreate,
  GuestPartnerAssignment,
  GuestPartnerCreate,
  GuestUpdate,
  InvitationResponse,
} from "@/lib/domain/schemas";
import { HttpError, notFound } from "@/lib/http";

import {
  getEventDetails,
  getInvitationCard,
  getPalette,
  invitationPlaces,
  type EventDetails,
  type InvitationCard,
  type InvitationPlace,
} from "./event";
import { toGuest, type Guest } from "./guest-model";
import { ensureWeddingPartyTable, getTable, tableExists } from "./tables";

export type { Guest } from "./guest-model";

/*
 * Guest rules (ported from the FastAPI version):
 *
 * - There is at most one bride and one groom. They are created as a pair,
 *   are each other's plus-one, have side "none", and can't be unpaired.
 * - Bride, groom and godparents always RSVP "yes" and sit at the single
 *   wedding party table, which is made for them when there is none.
 * - A plus-one is another guest row. The guest who brings them holds
 *   `partner_id`; the plus-one follows the guest's type, side, table and RSVP.
 * - Deleting a guest also deletes their partner.
 * - Everyone comes to the restaurant. Guests are ticked for the church and
 *   City Hall ceremonies, and a plus-one always follows their guest: ticking
 *   or unticking either one changes both. Pairing two guests ticks both for
 *   any ceremony either was ticked for. The bride, groom and godparents
 *   always attend both.
 * - Children are not guests on the list: a guest holds how many come with
 *   them (`children_count`), and each takes a seat at that guest's table and
 *   has a menu (`children_menus`: the children's menu, standard or
 *   vegetarian). Every invitation may bring children; the guests say how
 *   many and what they eat. A guest and their plus-one bring at most
 *   MAX_CHILDREN together.
 * - A pair gives one gift, recorded on the guest who brings the plus-one.
 *   Linking moves the plus-one's amount onto that guest (added to theirs);
 *   while linked the plus-one has none. Once unlinked, each can have one.
 *   The bride and groom don't give gifts, so none can be recorded on them.
 * - On an RSVP link each person invited answers for themselves. A linked
 *   pair always shares one answer, so when only one of the two comes they
 *   are unlinked: the other is marked "no" (and "no" for their ceremonies)
 *   and stays on the link through `rsvp_group_id`. When both come again they
 *   are linked again.
 * - Whoever comes alone may name a plus-one on the link (the couple's own
 *   plus-one or not). That plus-one becomes a guest on the list
 *   (`added_by_rsvp`), linked like any other, and is deleted again when the
 *   guest comes alone, with their pair, or not at all. A plus-one the couple
 *   added is never deleted by the link, only marked "no".
 */

type Executor = Kysely<Database>;

const COUPLE_PAIR_ONLY = "The bride and groom can only be paired with each other";

export async function getGuest(db: Executor, id: number, label = "Guest"): Promise<Guest> {
  const row = await db.selectFrom("guests").selectAll().where("id", "=", id).executeTakeFirst();
  if (!row) throw notFound(label);
  return toGuest(row);
}

async function findGuest(db: Executor, id: number): Promise<Guest | null> {
  const row = await db.selectFrom("guests").selectAll().where("id", "=", id).executeTakeFirst();
  return row ? toGuest(row) : null;
}

/** The guest whose `partner_id` points at this guest, if any. */
async function findPartnerOwner(db: Executor, guestId: number): Promise<Guest | null> {
  const row = await db.selectFrom("guests").selectAll().where("partner_id", "=", guestId).executeTakeFirst();
  return row ? toGuest(row) : null;
}

/** The guest linked to this one in either direction. */
async function findLinkedGuest(db: Executor, guest: Guest): Promise<Guest | null> {
  return guest.partner_id !== null ? findGuest(db, guest.partner_id) : findPartnerOwner(db, guest.id);
}

// ---------------------------------------------------------------------------
// History
// ---------------------------------------------------------------------------

const guestRefs = (ids: Array<number | null | undefined>) =>
  ids.filter((id): id is number => typeof id === "number").map((id) => ({ table: "guests" as const, id }));

/** Snapshot of a guest and whoever is linked to them. */
async function snapshotPair(
  db: Executor,
  guestId: number,
  extra: Array<number | null | undefined> = [],
): Promise<Snapshot[]> {
  const guest = await findGuest(db, guestId);
  const linked = guest ? await findLinkedGuest(db, guest) : null;
  return snapshot(db, guestRefs([guestId, linked?.id, ...extra]));
}

async function recordGuestChange(
  db: Executor,
  action: ChangeInput["action"],
  before: Snapshot[],
  ids: Array<number | null | undefined>,
  entityId: number,
  summary: string,
): Promise<void> {
  const after = await snapshot(db, guestRefs([...before.map((snap) => snap.id), ...ids]));
  await recordChange(db, { action, entity: "guests", entityId, summary, before, after });
}

interface NewGuestValues {
  name: string;
  guest_type: GuestType;
  guest_side: GuestSide;
  phone: string | null;
  menu_type: MenuType;
  plus_one: boolean;
  rsvp_status: RsvpStatus;
  table_id: number | null;
  gift_amount?: number | null;
  attends_church: boolean;
  attends_city_hall: boolean;
  children_count?: number;
  children_menus?: ChildMenu[];
  added_by_rsvp?: boolean;
  notes?: string | null;
}

/** Stored form of the children's menus: one per child, null without children. */
const menusColumn = (count: number, menus: readonly ChildMenu[] = []) =>
  count > 0 ? JSON.stringify(childMenusFor(count, menus)) : null;

/**
 * The children's menus after a change: given menus set the number of
 * children; a number alone keeps the menus already chosen and gives new
 * children the children's menu. Undefined when neither is given.
 */
export function changedChildMenus(
  current: readonly ChildMenu[],
  count?: number,
  menus?: ChildMenu[],
): ChildMenu[] | undefined {
  if (menus !== undefined) {
    if (count !== undefined && count !== menus.length) throw new HttpError(422, CHILDREN_MISMATCH);
    return menus;
  }
  return count === undefined ? undefined : childMenusFor(count, current);
}

/** Refuses more children than a guest and their plus-one may bring together; none is ever dropped to make them fit. */
function ensureChildrenFit(total: number): void {
  if (total > MAX_CHILDREN) throw new HttpError(422, tooManyChildren(total));
}

const childrenValues = (menus: ChildMenu[]) => ({ children_count: menus.length, children_menus: menus });

export const CHILDREN_MISMATCH = "Give one menu for each child";

const bit = (value: boolean) => (value ? 1 : 0) as 0 | 1;

async function insertGuest(db: Executor, values: NewGuestValues): Promise<Guest> {
  const row = await db
    .insertInto("guests")
    .values({
      ...values,
      partner_id: null,
      plus_one: bit(values.plus_one),
      attends_church: bit(values.attends_church),
      attends_city_hall: bit(values.attends_city_hall),
      children_count: values.children_count ?? 0,
      children_menus: menusColumn(values.children_count ?? 0, values.children_menus),
      added_by_rsvp: bit(values.added_by_rsvp ?? false),
    })
    .returningAll()
    .executeTakeFirstOrThrow();
  return toGuest(row);
}

/** Takes these guests off the RSVP link they answered on apart from their pair. */
async function leaveRsvpGroups(db: Executor, ids: number[]): Promise<void> {
  await db
    .updateTable("guests")
    .set({ rsvp_group_id: null })
    .where("id", "in", ids)
    .where("rsvp_group_id", "is not", null)
    .execute();
}

async function saveGuest(db: Executor, guest: Guest): Promise<void> {
  // The RSVP link fields are managed by their own functions below.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id, rsvp_token, rsvp_responded_at, rsvp_message, rsvp_group_id, ...values } = guest;
  await db
    .updateTable("guests")
    .set({
      ...values,
      plus_one: bit(values.plus_one),
      children_menus: menusColumn(values.children_count, values.children_menus),
      added_by_rsvp: bit(values.added_by_rsvp),
      // The couple is at both ceremonies whatever was asked.
      attends_church: bit(values.attends_church || requiresConfirmedRsvp(values.guest_type)),
      attends_city_hall: bit(values.attends_city_hall || requiresConfirmedRsvp(values.guest_type)),
      // An answer only stands while the guest is invited to that ceremony.
      church_answer: values.attends_church || requiresConfirmedRsvp(values.guest_type) ? values.church_answer : null,
      city_hall_answer:
        values.attends_city_hall || requiresConfirmedRsvp(values.guest_type) ? values.city_hall_answer : null,
    })
    .where("id", "=", id)
    .execute();
}

async function ensureUniqueCoupleType(db: Executor, type: GuestType, excludeGuestId?: number): Promise<void> {
  if (!isCoupleType(type)) return;
  let query = db.selectFrom("guests").select("id").where("guest_type", "=", type);
  if (excludeGuestId !== undefined) query = query.where("id", "!=", excludeGuestId);
  if (await query.executeTakeFirst()) {
    throw new HttpError(409, `Only one ${type} can be added`);
  }
}

/** The wedding party table, which ensureWeddingPartyTable() has made sure there is. */
async function getWeddingPartyTableId(db: Executor): Promise<number> {
  return (
    await db.selectFrom("tables").select("id").where("table_type", "=", "wedding_party").executeTakeFirstOrThrow()
  ).id;
}

/**
 * Links `guest` (who brings the plus-one) with `partner`, aligning the
 * partner's type, side, table and RSVP with the guest. Mutates both.
 */
function linkGuestRecords(guest: Guest, partner: Guest, weddingPartyTableId: number | null): void {
  const roles = new Set([guest.guest_type, partner.guest_type]);
  const couplePair = roles.has("bride") && roles.has("groom");
  const godparentPair = roles.has("godparent");
  if ((isCoupleType(guest.guest_type) || isCoupleType(partner.guest_type)) && !couplePair) {
    throw new HttpError(422, COUPLE_PAIR_ONLY);
  }

  guest.plus_one = true;
  guest.partner_id = partner.id;
  // A plus-one comes along to every ceremony.
  guest.attends_church = partner.attends_church = guest.attends_church || partner.attends_church;
  guest.attends_city_hall = partner.attends_city_hall = guest.attends_city_hall || partner.attends_city_hall;
  partner.table_id = couplePair || godparentPair ? weddingPartyTableId : guest.table_id;
  const rsvp = requiresConfirmedRsvp(guest.guest_type) ? "yes" : guest.rsvp_status;
  guest.rsvp_status = rsvp;
  partner.rsvp_status = rsvp;

  if (couplePair) {
    guest.guest_side = "none";
    partner.guest_side = "none";
    guest.rsvp_status = "yes";
    partner.rsvp_status = "yes";
    partner.plus_one = true;
    partner.partner_id = guest.id;
  } else if (godparentPair) {
    const sharedSide = guest.guest_type === "godparent" ? guest.guest_side : partner.guest_side;
    guest.guest_type = "godparent";
    partner.guest_type = "godparent";
    guest.guest_side = sharedSide;
    partner.guest_side = sharedSide;
    guest.table_id = weddingPartyTableId;
    guest.rsvp_status = "yes";
    partner.rsvp_status = "yes";
    partner.plus_one = false;
    partner.partner_id = null;
  } else {
    partner.guest_type = guest.guest_type;
    partner.guest_side = guest.guest_side;
    partner.plus_one = false;
    partner.partner_id = null;
  }
  if (!couplePair) moveGiftToHolder(guest, partner);
}

/** The pair's gift is recorded once, on the guest who brings the plus-one. */
function moveGiftToHolder(holder: Guest, plusOne: Guest): void {
  if (plusOne.gift_amount == null) return;
  holder.gift_amount = (holder.gift_amount ?? 0) + plusOne.gift_amount;
  plusOne.gift_amount = null;
}

const COUPLE_GIFT = "The bride and groom don't give gifts";
export const PLUS_ONE_GIFT = "A couple's gift is recorded on the guest who brings the plus-one";

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export async function listGuests(
  db: DB,
  options: {
    offset: number;
    limit: number;
    guestType?: GuestType;
    guestSide?: GuestSide;
    menuType?: MenuType;
  },
): Promise<Guest[]> {
  let query = db.selectFrom("guests").selectAll();
  if (options.guestType) query = query.where("guest_type", "=", options.guestType);
  if (options.guestSide) query = query.where("guest_side", "=", options.guestSide);
  if (options.menuType) query = query.where("menu_type", "=", options.menuType);
  const rows = await query.orderBy("id").offset(options.offset).limit(options.limit).execute();
  return rows.map(toGuest);
}

/** Case-insensitive substring search on the guest name. */
export async function searchGuestsByName(db: DB, term: string): Promise<Guest[]> {
  const search = term.trim().toLowerCase();
  if (!search) return [];
  const pattern = `%${search.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
  const rows = await db
    .selectFrom("guests")
    .selectAll()
    // Postgres and SQLite both accept an explicit ESCAPE character.
    .where(sql<boolean>`lower(name) like ${pattern} escape '\\'`)
    .orderBy("id")
    .limit(1000)
    .execute();
  return rows.map(toGuest);
}

export async function findGuestByExactName(db: DB, name: string): Promise<Guest> {
  const row = await db.selectFrom("guests").selectAll().where("name", "=", name).orderBy("id").executeTakeFirst();
  if (!row) throw notFound("Guest");
  return toGuest(row);
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

export async function createGuest(db: DB, input: GuestCreate): Promise<Guest> {
  return db.transaction().execute(async (trx) => {
    if (input.partner_id !== null) {
      throw new HttpError(422, "partner_id is assigned automatically");
    }
    if (isCoupleType(input.guest_type) && (!input.plus_one || input.partner === null)) {
      throw new HttpError(422, "The bride and groom must be created as a pair");
    }
    if (isCoupleType(input.guest_type) && input.gift_amount !== null) throw new HttpError(422, COUPLE_GIFT);
    await ensureUniqueCoupleType(trx, input.guest_type);
    if (input.plus_one !== (input.partner !== null)) {
      throw new HttpError(422, "plus_one must be true exactly when partner details are provided");
    }

    const special = requiresConfirmedRsvp(input.guest_type);
    const children = changedChildMenus([], input.children_count, input.children_menus) ?? [];
    if (special) await ensureWeddingPartyTable(trx, 1 + children.length + (input.partner ? 1 : 0));
    const weddingPartyTableId = special ? await getWeddingPartyTableId(trx) : null;
    const tableId = special ? weddingPartyTableId : input.table_id;
    if (tableId !== null && !(await tableExists(trx, tableId))) {
      throw new HttpError(422, "Selected table does not exist");
    }

    // The couple and godparents attend both ceremonies unless told otherwise.
    // The couple and godparents always attend both ceremonies.
    const attends_church = special || (input.attends_church ?? false);
    const attends_city_hall = special || (input.attends_city_hall ?? false);
    const guest = await insertGuest(trx, {
      name: input.name,
      attends_church,
      attends_city_hall,
      guest_type: input.guest_type,
      guest_side: input.guest_side,
      phone: input.phone,
      menu_type: input.menu_type,
      plus_one: input.plus_one,
      rsvp_status: special ? "yes" : input.rsvp_status,
      table_id: tableId,
      gift_amount: input.gift_amount,
      ...childrenValues(children),
      notes: input.notes,
    });
    let partnerId: number | null = null;

    if (input.partner !== null) {
      const couple = isCoupleType(input.guest_type);
      const partnerType = couple ? oppositeCoupleType(input.guest_type) : input.guest_type;
      const partnerSide = couple ? "none" : input.guest_side;
      await ensureUniqueCoupleType(trx, partnerType);
      const partner = await insertGuest(trx, {
        ...input.partner,
        guest_type: partnerType,
        guest_side: partnerSide,
        attends_church,
        attends_city_hall,
        plus_one: false,
        rsvp_status: requiresConfirmedRsvp(partnerType) ? "yes" : "pending",
        table_id: tableId,
      });
      linkGuestRecords(guest, partner, weddingPartyTableId);
      await saveGuest(trx, guest);
      await saveGuest(trx, partner);
      partnerId = partner.id;
    }

    const summary = input.partner
      ? `Added guest ${guest.name} with plus-one ${input.partner.name}`
      : `Added guest ${guest.name}`;
    await recordGuestChange(trx, "create", [], [guest.id, partnerId], guest.id, summary);
    return getGuest(trx, guest.id);
  });
}

export async function assignGuestPartner(db: DB, guestId: number, assignment: GuestPartnerAssignment): Promise<Guest> {
  return db.transaction().execute(async (trx) => {
    for (const id of [guestId, assignment.partner_guest_id]) {
      const one = id === null ? null : await findGuest(trx, id);
      if (one && requiresConfirmedRsvp(one.guest_type)) await ensureWeddingPartyTable(trx, 1);
    }
    const before = await snapshotPair(trx, guestId, [assignment.partner_guest_id]);
    const guest = await getGuest(trx, guestId);
    let weddingPartyTableId: number | null = null;
    if (requiresConfirmedRsvp(guest.guest_type)) {
      weddingPartyTableId = await getWeddingPartyTableId(trx);
      guest.table_id = weddingPartyTableId;
    }

    let partner: Guest;
    if (assignment.partner_guest_id !== null) {
      partner = await getGuest(trx, assignment.partner_guest_id, "Plus-one guest");
    } else {
      const newPartner = assignment.new_partner as GuestPartnerCreate;
      const couple = isCoupleType(guest.guest_type);
      const partnerType = couple ? oppositeCoupleType(guest.guest_type) : guest.guest_type;
      if (couple) await ensureUniqueCoupleType(trx, partnerType);
      partner = await insertGuest(trx, {
        ...newPartner,
        guest_type: partnerType,
        guest_side: couple ? "none" : guest.guest_side,
        attends_church: guest.attends_church,
        attends_city_hall: guest.attends_city_hall,
        plus_one: false,
        rsvp_status: guest.rsvp_status,
        table_id: weddingPartyTableId ?? guest.table_id,
      });
    }

    if (guest.id === partner.id) {
      throw new HttpError(422, "A guest cannot be their own plus-one");
    }
    if (guest.partner_id === partner.id && partner.partner_id === guest.id) {
      return guest;
    }
    if (guest.partner_id !== null) {
      throw new HttpError(409, "Guest already has a plus-one");
    }
    if (await findPartnerOwner(trx, guest.id)) {
      throw new HttpError(409, "Guest is already another guest's plus-one");
    }
    if (partner.partner_id !== null || partner.plus_one || (await findPartnerOwner(trx, partner.id))) {
      throw new HttpError(409, "Selected guest is already paired");
    }
    if (requiresConfirmedRsvp(partner.guest_type)) {
      weddingPartyTableId = await getWeddingPartyTableId(trx);
      guest.table_id = weddingPartyTableId;
    }

    if (isCoupleType(guest.guest_type)) {
      const expectedPartnerType = oppositeCoupleType(guest.guest_type);
      if (partner.guest_type !== expectedPartnerType) throw new HttpError(422, COUPLE_PAIR_ONLY);
      await ensureUniqueCoupleType(trx, guest.guest_type, guest.id);
      await ensureUniqueCoupleType(trx, expectedPartnerType, partner.id);
    } else if (isCoupleType(partner.guest_type)) {
      throw new HttpError(422, COUPLE_PAIR_ONLY);
    }

    ensureChildrenFit(guest.children_count + partner.children_count);

    linkGuestRecords(guest, partner, weddingPartyTableId);
    await saveGuest(trx, guest);
    await saveGuest(trx, partner);
    // Paired by hand: neither stays on a link they answered on apart from a former pair.
    await leaveRsvpGroups(trx, [guest.id, partner.id]);
    await recordGuestChange(trx, "update", before, [partner.id], guest.id, `Paired ${guest.name} with ${partner.name}`);
    return getGuest(trx, guest.id);
  });
}

export async function removeGuestPartner(db: DB, guestId: number): Promise<{ ok: true }> {
  await db.transaction().execute(async (trx) => {
    const before = await snapshotPair(trx, guestId);
    const guest = await getGuest(trx, guestId);
    if (isCoupleType(guest.guest_type)) {
      throw new HttpError(409, "The bride and groom must remain paired");
    }
    if (guest.partner_id !== null) {
      await saveGuest(trx, { ...guest, partner_id: null, plus_one: false });
    } else {
      const owner = await findPartnerOwner(trx, guest.id);
      if (owner) {
        await saveGuest(trx, { ...owner, partner_id: null, plus_one: false });
      } else {
        await saveGuest(trx, { ...guest, plus_one: false });
      }
    }
    // Once unlinked, a plus-one named on an RSVP link is an ordinary guest.
    // Nor does either stay on a link they answered on apart from a former pair.
    const ids = before.map((snap) => snap.id);
    await trx.updateTable("guests").set({ added_by_rsvp: 0 }).where("id", "in", ids).execute();
    await leaveRsvpGroups(trx, ids);
    await recordGuestChange(trx, "update", before, [], guest.id, `Unpaired ${guest.name} from their plus-one`);
  });
  return { ok: true };
}

/** Sets a guest's RSVP; their linked partner gets the same answer. */
export async function updateGuestRsvp(db: DB, guestId: number, status: RsvpStatus): Promise<Guest> {
  return db.transaction().execute(async (trx) => {
    const { guest_type } = await getGuest(trx, guestId);
    if (requiresConfirmedRsvp(guest_type)) await ensureWeddingPartyTable(trx);
    const before = await snapshotPair(trx, guestId);
    const guest = await getGuest(trx, guestId);
    const previous = guest.rsvp_status;
    await applyRsvp(trx, guest, status);
    // A message belongs to the guest's own answer: once the couple changes
    // the answer by hand it goes; the guest can leave a new one on their link.
    if (guest.rsvp_status !== previous) {
      const linked = await findLinkedGuest(trx, guest);
      const ids = linked ? [guest.id, linked.id] : [guest.id];
      await trx.updateTable("guests").set({ rsvp_message: null }).where("id", "in", ids).execute();
    }
    await recordGuestChange(trx, "update", before, [], guest.id, `Set RSVP of ${guest.name} to ${status}`);
    return getGuest(trx, guest.id);
  });
}

/** Sets the RSVP of `guest` (mutated) and their linked partner. */
async function applyRsvp(trx: Executor, guest: Guest, status: RsvpStatus): Promise<void> {
  const special = requiresConfirmedRsvp(guest.guest_type);
  if (special && status !== "yes") {
    throw new HttpError(422, "Bride, groom, and godparent RSVP is always yes");
  }
  const changed = !special && guest.rsvp_status !== status;
  guest.rsvp_status = special ? "yes" : status;
  if (special) guest.table_id = await getWeddingPartyTableId(trx);
  await saveGuest(trx, guest);

  const linked = await findLinkedGuest(trx, guest);
  if (linked) {
    linked.rsvp_status = status;
    if (special) linked.table_id = guest.table_id;
    await saveGuest(trx, linked);
  }

  // An answer counts as a reply however it arrived (RSVP link or set by
  // hand); going back to "pending" clears it.
  if (changed) {
    const ids = linked ? [guest.id, linked.id] : [guest.id];
    const respondedAt = status === "pending" ? null : Date.now();
    await trx.updateTable("guests").set({ rsvp_responded_at: respondedAt }).where("id", "in", ids).execute();
    // The answer covers the ceremonies they are invited to as well: back to
    // "pending" clears those answers, yes / no applies to them too. (An RSVP
    // link sets each ceremony's own answer right after this.)
    const ceremonyAnswer = status === "pending" ? null : status;
    // Booleans differ between SQLite and Postgres, so pick the invited guests here.
    const rows = await trx
      .selectFrom("guests")
      .select(["id", "attends_church", "attends_city_hall"])
      .where("id", "in", ids)
      .execute();
    for (const ceremony of CEREMONIES) {
      const invited = rows.filter((row) => Boolean(row[CEREMONY_COLUMN[ceremony]])).map((row) => row.id);
      if (!invited.length) continue;
      await trx
        .updateTable("guests")
        .set({ [CEREMONY_ANSWER_COLUMN[ceremony]]: ceremonyAnswer })
        .where("id", "in", invited)
        .execute();
    }
  }
}

export async function updateGuest(db: DB, guestId: number, update: GuestUpdate): Promise<Guest> {
  return db.transaction().execute(async (trx) => {
    const { guest_type } = await getGuest(trx, guestId);
    const madeTable = requiresConfirmedRsvp(update.guest_type ?? guest_type) && (await ensureWeddingPartyTable(trx));
    const before = await snapshotPair(trx, guestId);
    const guest = await getGuest(trx, guestId);

    const changes = Object.fromEntries(Object.entries(update).filter(([, value]) => value !== undefined)) as Partial<
      Record<keyof GuestUpdate, unknown>
    >;
    for (const field of [
      "name",
      "guest_type",
      "guest_side",
      "menu_type",
      "attends_church",
      "attends_city_hall",
      "children_count",
    ] as const) {
      if (field in changes && changes[field] === null) {
        throw new HttpError(422, "Guest fields cannot be null");
      }
    }
    const has = (field: keyof GuestUpdate) => field in changes;

    if (update.table_id != null && !(await tableExists(trx, update.table_id))) {
      throw new HttpError(422, "Selected table does not exist");
    }

    const placementChanged = has("table_id") || has("guest_type") || has("guest_side");
    const ceremoniesChanged = update.attends_church !== undefined || update.attends_city_hall !== undefined;
    const linked =
      isCoupleType(guest.guest_type) || placementChanged || ceremoniesChanged
        ? await findLinkedGuest(trx, guest)
        : null;

    const targetType = update.guest_type ?? guest.guest_type;
    const targetSide = update.guest_side ?? guest.guest_side;
    const special = requiresConfirmedRsvp(targetType);
    if (isCoupleType(guest.guest_type) && targetType !== guest.guest_type) {
      throw new HttpError(409, "The bride and groom roles cannot be changed after pairing");
    }
    if (isCoupleType(targetType)) {
      if (targetSide !== "none") throw new HttpError(422, "Bride and groom guests must have no side");
      if (!linked) throw new HttpError(409, "Pair the bride and groom before assigning a couple role");
      const expectedPartnerType = oppositeCoupleType(targetType);
      if (linked.guest_type !== expectedPartnerType) {
        throw new HttpError(409, "The bride and groom must remain paired with each other");
      }
      await ensureUniqueCoupleType(trx, targetType, guest.id);
      await ensureUniqueCoupleType(trx, expectedPartnerType, linked.id);
    } else if (targetSide === "none") {
      throw new HttpError(422, "No side is reserved for bride and groom guests");
    }

    let tableId = has("table_id") ? (update.table_id ?? null) : guest.table_id;
    if (special) {
      const weddingPartyTableId = await getWeddingPartyTableId(trx);
      // The form sends no table when there was none to show.
      if (has("table_id") && tableId !== weddingPartyTableId && !(madeTable && tableId === null)) {
        throw new HttpError(422, "Bride, groom, and godparents must use the Wedding Party table");
      }
      tableId = weddingPartyTableId;
    }

    if (update.name != null) guest.name = update.name;
    if (has("phone")) guest.phone = update.phone ?? null;
    if (update.menu_type != null) guest.menu_type = update.menu_type;
    if (has("gift_amount") && (update.gift_amount ?? null) !== guest.gift_amount) {
      if (isCoupleType(guest.guest_type)) throw new HttpError(422, COUPLE_GIFT);
      if (update.gift_amount != null && guest.partner_id === null && (await findPartnerOwner(trx, guest.id))) {
        throw new HttpError(422, PLUS_ONE_GIFT);
      }
      guest.gift_amount = update.gift_amount ?? null;
    }
    if (update.attends_church !== undefined) guest.attends_church = update.attends_church;
    if (update.attends_city_hall !== undefined) guest.attends_city_hall = update.attends_city_hall;
    const children = changedChildMenus(guest.children_menus, update.children_count, update.children_menus);
    // Only more children are refused: a pair entered before the limit was shared can still be saved or lowered.
    if (children && children.length > guest.children_count) {
      const companion = await findLinkedGuest(trx, guest);
      ensureChildrenFit(children.length + (companion?.children_count ?? 0));
    }
    if (children) Object.assign(guest, childrenValues(children));
    if (has("notes")) guest.notes = update.notes ?? null;
    guest.guest_type = targetType;
    guest.guest_side = targetSide;
    if (has("table_id") || special) guest.table_id = tableId;
    if (special) guest.rsvp_status = "yes";
    await saveGuest(trx, guest);

    // As in the Python version, special guests always resync their partner.
    if (linked && (placementChanged || special)) {
      if (has("table_id") || special) linked.table_id = tableId;
      if (isCoupleType(targetType)) {
        linked.guest_type = oppositeCoupleType(targetType);
        linked.guest_side = "none";
        linked.rsvp_status = "yes";
        linked.table_id = tableId;
      } else if (targetType === "godparent") {
        linked.guest_type = "godparent";
        linked.guest_side = targetSide;
        linked.rsvp_status = "yes";
        linked.table_id = tableId;
      } else {
        if (has("guest_type")) linked.guest_type = targetType;
        if (has("guest_side")) linked.guest_side = targetSide;
      }
      await saveGuest(trx, linked);
    }
    // The plus-one follows to the church and City Hall.
    if (linked && ceremoniesChanged) {
      linked.attends_church = guest.attends_church;
      linked.attends_city_hall = guest.attends_city_hall;
      await saveGuest(trx, linked);
    }

    const onlySeating = Object.keys(changes).every((field) => field === "table_id");
    const seatedAt = onlySeating && guest.table_id !== null ? await getTable(trx, guest.table_id) : null;
    const summary = !onlySeating
      ? `Edited guest ${guest.name}`
      : seatedAt === null
        ? `Removed ${guest.name} from their table`
        : `Seated ${guest.name}${linked ? ` and ${linked.name}` : ""} at table ${seatedAt.table_number}`;
    await recordGuestChange(trx, "update", before, [], guest.id, summary);
    return getGuest(trx, guest.id);
  });
}

const CEREMONY_NAME: Record<Ceremony, string> = { church: "church", city_hall: "City Hall" };

/**
 * Sets exactly who attends a ceremony: the listed guests and their plus-ones
 * are ticked, all others unticked. The couple and godparents stay ticked either way.
 */
export async function setCeremonyGuests(db: DB, input: CeremonyGuests): Promise<Guest[]> {
  return db.transaction().execute(async (trx) => {
    const column = CEREMONY_COLUMN[input.ceremony];
    const rows = await trx.selectFrom("guests").select(["id", "guest_type", "partner_id", column]).execute();
    const known = new Set(rows.map((row) => row.id));
    if (input.guest_ids.some((id) => !known.has(id)))
      throw new HttpError(422, "Some of the selected guests do not exist");
    // A plus-one comes along with their guest, whichever of the two was listed.
    const wanted = new Set(input.guest_ids);
    for (const row of rows) {
      if (row.partner_id == null) continue;
      if (wanted.has(row.id)) wanted.add(row.partner_id);
      else if (wanted.has(row.partner_id)) wanted.add(row.id);
    }

    const changed = rows.filter(
      (row) => Boolean(row[column]) !== (wanted.has(row.id) || requiresConfirmedRsvp(row.guest_type)),
    );
    if (changed.length) {
      const before = await snapshot(trx, guestRefs(changed.map((row) => row.id)));
      const add = changed.filter((row) => !row[column]).map((row) => row.id);
      const remove = changed.filter((row) => row[column]).map((row) => row.id);
      if (add.length)
        await trx
          .updateTable("guests")
          .set({ [column]: 1 })
          .where("id", "in", add)
          .execute();
      if (remove.length) {
        await trx
          .updateTable("guests")
          .set({ [column]: 0, [CEREMONY_ANSWER_COLUMN[input.ceremony]]: null })
          .where("id", "in", remove)
          .execute();
      }
      const count = rows.filter((row) => wanted.has(row.id) || requiresConfirmedRsvp(row.guest_type)).length;
      await recordChange(trx, {
        action: "update",
        entity: "guests",
        entityId: null,
        summary: `Invited ${count} ${count === 1 ? "guest" : "guests"} to the ${CEREMONY_NAME[input.ceremony]} ceremony`,
        before,
        after: await snapshot(trx, guestRefs(changed.map((row) => row.id))),
      });
    }
    const all = await trx.selectFrom("guests").selectAll().orderBy("id").execute();
    return all.map(toGuest).filter((guest) => guest[column]);
  });
}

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
    const before = await snapshot(trx, guestRefs([...ids, ...grouped.map((row) => row.id)]));
    if (grouped.length)
      await leaveRsvpGroups(
        trx,
        grouped.map((row) => row.id),
      );
    // Unlink first so the rows can go in any order on every database.
    await trx.updateTable("guests").set({ partner_id: null }).where("id", "in", ids).execute();
    await trx.deleteFrom("guests").where("id", "in", ids).execute();
    const summary = linked ? `Deleted guest ${guest.name} and plus-one ${linked.name}` : `Deleted guest ${guest.name}`;
    await recordGuestChange(trx, "delete", before, [], guest.id, summary);
    await forgetGoneGuests(trx, currentEventId());
  });
  return { ok: true };
}

// ---------------------------------------------------------------------------
// RSVP links
// ---------------------------------------------------------------------------

/*
 * Each invitation (a guest, plus their partner if they have one) can get a
 * private link /rsvp/<token>. The token is 128 random bits; whoever holds the
 * link can answer for everyone on that invitation, and nothing else.
 *
 * Each person invited on the link answers for themselves: both come, one of
 * them, or nobody. A linked pair always shares one answer, so when only one
 * of them comes they are unlinked: the other is marked "no" and stays on the
 * link through `rsvp_group_id` (the id of the guest holding the link). The one who comes alone may
 * name a plus-one of their own there (`added_by_rsvp`), who is deleted again
 * when dropped; a partner the couple added is never deleted by the link.
 * When both come again they are linked again, the holder bringing the other.
 */

export interface InvitationGuest {
  id: number;
  name: string;
  menu_type: MenuType;
  rsvp_status: RsvpStatus;
  always_attending: boolean;
  /**
   * They come to at least one place: the party, or a ceremony they are invited
   * to (someone who comes only to a ceremony has rsvp_status "no"). True for
   * everyone on an invitation not answered yet.
   */
  coming: boolean;
}

export interface Invitation {
  /** The people invited on this link by name, A to Z (not a plus-one named here), each with their own answer. */
  guests: InvitationGuest[];
  responded_at: number | null;
  /** The invitation has a yes or no answer (from the link or set by the couple). */
  answered: boolean;
  /** Last day (YYYY-MM-DD) the link takes an answer; null without an event date. */
  change_deadline: string | null;
  /** False once the deadline has passed: the link then only shows the answer the couple has. */
  can_change: boolean;
  /** The wedding's colours, for the page. */
  palette: Palette;
  /** What the link opens with before the form; null opens the form. */
  card: InvitationCard | null;
  /** When and where the party is: the same for every invitation. */
  event: Pick<EventDetails, "event_date" | "event_time" | "location_name" | "location_address" | "location_url">;
  /** Every place on this invitation in the order of the day: ceremonies its guests attend, then the party. */
  places: InvitationPlace[];
  /** Their answer for each ceremony on the invitation (null: not answered yet). */
  ceremony_answers: Partial<Record<Ceremony, CeremonyAnswer | null>>;
  /** Children coming: what the couple entered, or the guests' own answer. */
  children_count: number;
  /** Each child's menu, one per child. */
  children_menus: ChildMenu[];
  /** Whoever comes alone may bring a plus-one and name them here. */
  plus_one_allowed: boolean;
  /** The plus-one named on this link (not listed in `guests`) and the guest who brings them. */
  plus_one: { id: number; name: string; menu_type: MenuType; with_guest_id: number } | null;
  /** The message they left the couple with their answer. */
  message: string | null;
}

export const NO_LINK_FOR_WEDDING_PARTY = "The bride, groom and godparents don't need an RSVP link";
export const NOT_ON_INVITATION = "Some of these guests are not on this invitation";
export const PLUS_ONE_ONLY_ALONE = "Only a guest who comes alone can bring a plus-one";

/** Returns the invitation's link token, creating one if needed. */
export async function ensureRsvpToken(db: DB, guestId: number): Promise<{ token: string }> {
  return db.transaction().execute(async (trx) => {
    const guest = await getGuest(trx, guestId);
    // They always attend and know the plan; a link would only ask them again.
    if (requiresConfirmedRsvp(guest.guest_type)) throw new HttpError(422, NO_LINK_FOR_WEDDING_PARTY);
    const linked = await findLinkedGuest(trx, guest);
    const existing = guest.rsvp_token ?? linked?.rsvp_token;
    if (existing) return { token: existing };
    // Someone who answered apart from their pair stays on that pair's link,
    // as long as it still opens.
    for (const holderId of [guest.rsvp_group_id, linked?.rsvp_group_id]) {
      const token = holderId == null ? null : (await findGuest(trx, holderId))?.rsvp_token;
      if (token && (await findInvitation(trx, token))) return { token };
    }
    // The guest who brought the plus-one holds the link for both.
    const holder = linked && linked.partner_id === guest.id && guest.partner_id === null ? linked : guest;
    const token = randomBytes(16).toString("base64url");
    await trx.updateTable("guests").set({ rsvp_token: token }).where("id", "=", holder.id).execute();
    return { token };
  });
}

interface FoundInvitation {
  holder: Guest;
  /** Everyone on the invitation (the holder first), the plus-one named on the link included. */
  members: Guest[];
}

async function findInvitation(db: Executor, token: string): Promise<FoundInvitation | null> {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;
  const row = await db.selectFrom("guests").selectAll().where("rsvp_token", "=", token).executeTakeFirst();
  if (!row) return null;
  const holder = toGuest(row);
  // A link made before the guest became bride, groom or godparent no longer opens.
  if (requiresConfirmedRsvp(holder.guest_type)) return null;
  const members = [holder];
  const add = (guest: Guest | null) => {
    if (guest && !members.some((member) => member.id === guest.id)) members.push(guest);
  };
  add(await findLinkedGuest(db, holder));
  // Whoever answered apart from the holder's pair, with the plus-one they
  // named on this link. A partner the couple paired them with by hand is not
  // on this link (pairing by hand also takes them off it).
  const grouped = await db
    .selectFrom("guests")
    .selectAll()
    .where("rsvp_group_id", "=", holder.id)
    .orderBy("id")
    .execute();
  for (const guest of grouped.map(toGuest)) {
    if (requiresConfirmedRsvp(guest.guest_type)) continue;
    add(guest);
    const linked = await findLinkedGuest(db, guest);
    if (linked?.added_by_rsvp) add(linked);
  }
  return { holder, members };
}

/** The guest said yes to the party or to a ceremony they are invited to. */
function isComingAnywhere(guest: Guest): boolean {
  return (
    guest.rsvp_status === "yes" ||
    CEREMONIES.some((kind) => guest[CEREMONY_COLUMN[kind]] && guest[CEREMONY_ANSWER_COLUMN[kind]] === "yes")
  );
}

/** The people invited on the link: everyone but a plus-one named there. */
function invitedMembers(found: FoundInvitation): Guest[] {
  return found.members.filter((guest) => guest.id === found.holder.id || !guest.added_by_rsvp);
}

/** The plus-one named on the link, with the invited guest who brings them. */
function rsvpPlusOne(found: FoundInvitation): { guest: Guest; with: Guest } | null {
  const invited = invitedMembers(found);
  for (const guest of found.members) {
    if (invited.includes(guest)) continue;
    const bringer = invited.find((member) => member.partner_id === guest.id || guest.partner_id === member.id);
    if (bringer) return { guest, with: bringer };
  }
  return null;
}

/** What guests see of the party: the place itself, not the planner's venue record. */
function guestEventView(event: EventDetails): Invitation["event"] {
  const { event_date, event_time, location_name, location_address, location_url } = event;
  return { event_date, event_time, location_name, location_address, location_url };
}

/** The wedding's time zone: the deadline ends at midnight there. */
const EVENT_TIME_ZONE = "Europe/Bucharest";

/** Today's date (YYYY-MM-DD) where the wedding takes place. */
export function eventToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: EVENT_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

async function toInvitation(db: Executor, found: FoundInvitation): Promise<Invitation> {
  const event = await getEventDetails(db);
  const answered = found.holder.rsvp_responded_at != null && found.holder.rsvp_status !== "pending";
  const deadline = answerChangeDeadline(event.event_date);
  const places = invitationPlaces(event, {
    church: found.members.some((guest) => guest.attends_church),
    city_hall: found.members.some((guest) => guest.attends_city_hall),
  });
  const plusOne = rsvpPlusOne(found);
  // Someone who doesn't come answers no everywhere: show the answer of those who come.
  const ceremonyAnswer = (kind: Ceremony) => {
    const answers = found.members
      .filter((guest) => guest[CEREMONY_COLUMN[kind]])
      .map((guest) => guest[CEREMONY_ANSWER_COLUMN[kind]]);
    return answers.find((value) => value === "yes") ?? answers[0] ?? null;
  };
  return {
    guests: invitedMembers(found)
      .sort((a, b) => a.name.localeCompare(b.name, "ro") || a.id - b.id)
      .map((guest) => ({
        id: guest.id,
        name: guest.name,
        menu_type: guest.menu_type,
        rsvp_status: guest.rsvp_status,
        always_attending: requiresConfirmedRsvp(guest.guest_type),
        coming: !answered || isComingAnywhere(guest),
      })),
    responded_at: found.holder.rsvp_responded_at,
    answered,
    change_deadline: deadline,
    // After the deadline only the couple changes answers, in the guest editor.
    can_change: deadline === null || eventToday() <= deadline,
    palette: await getPalette(db),
    card: await getInvitationCard(db),
    event: guestEventView(event),
    places,
    ceremony_answers: Object.fromEntries(
      places
        .map((place) => place.kind)
        .filter((kind): kind is Ceremony => kind !== "restaurant")
        .map((kind) => [kind, ceremonyAnswer(kind)]),
    ),
    children_count: found.members.reduce((sum, guest) => sum + guest.children_count, 0),
    children_menus: found.members.flatMap((guest) => guest.children_menus),
    plus_one_allowed: true,
    plus_one: plusOne && {
      id: plusOne.guest.id,
      name: plusOne.guest.name,
      menu_type: plusOne.guest.menu_type,
      with_guest_id: plusOne.with.id,
    },
    message: found.holder.rsvp_message,
  };
}

/** The wedding an RSVP link belongs to, or null when the token is unknown. The rest of the request is about that one. */
export async function invitationEventId(db: DB, token: string): Promise<number | null> {
  const row = await acrossEvents(db)
    .selectFrom("guests")
    .select("event_id")
    .where("rsvp_token", "=", token)
    .executeTakeFirst();
  return row?.event_id ?? null;
}

/** The invitation behind a link, or null when the token is unknown. */
export async function getInvitation(db: DB, token: string): Promise<Invitation | null> {
  const found = await findInvitation(db, token);
  return found ? toInvitation(db, found) : null;
}

/** Unlinks these guests from each other (the plus-one flag goes with the link). */
async function unlinkGuests(trx: Executor, ids: number[]): Promise<void> {
  await trx.updateTable("guests").set({ partner_id: null, plus_one: 0 }).where("id", "in", ids).execute();
}

/**
 * Sorts out who comes with whom: drops the plus-one named on the link when
 * they no longer come, separates a pair when only one of them comes, links
 * two separated guests who both come again, and adds or renames the plus-one
 * of the one who comes alone. Returns the summary notes, the added guest and whether one was deleted.
 */
async function arrangeCompanions(
  trx: Executor,
  found: FoundInvitation,
  coming: Guest[],
  away: Guest[],
  wanted: InvitationResponse["plus_one"],
): Promise<{ notes: string[]; addedId: number | null; removed: boolean }> {
  const notes: string[] = [];
  const alone = coming.length === 1 ? coming[0] : null;
  const current = rsvpPlusOne(found);
  const keepCurrent = current !== null && alone !== null && current.with.id === alone.id && wanted !== null;
  if (current && !keepCurrent) {
    // Nobody, or someone else, brings them now: they leave the list.
    await unlinkGuests(trx, [current.guest.id, current.with.id]);
    await trx.deleteFrom("guests").where("id", "=", current.guest.id).execute();
    notes.push(`removed plus-one ${current.guest.name}`);
  }

  // Someone who doesn't come is no longer anyone's plus-one; the couple's
  // pairing is kept when neither of the two comes.
  const comingIds = new Set(coming.map((guest) => guest.id));
  for (const member of away) {
    const linked = await findLinkedGuest(trx, await getGuest(trx, member.id));
    if (linked && comingIds.has(linked.id)) await unlinkGuests(trx, [member.id, linked.id]);
  }

  if (coming.length === 2) {
    const first = await getGuest(trx, coming[0].id);
    const second = await getGuest(trx, coming[1].id);
    if (!(await findLinkedGuest(trx, first)) && !(await findLinkedGuest(trx, second))) {
      // Separated earlier, both come again: the first (the holder when coming) brings the other.
      linkGuestRecords(first, second, null);
      await saveGuest(trx, first);
      await saveGuest(trx, second);
      notes.push(`${first.name} and ${second.name} come together`);
    }
  }

  let addedId: number | null = null;
  if (alone && wanted) {
    if (keepCurrent) {
      await trx
        .updateTable("guests")
        .set({ name: wanted.name, menu_type: wanted.menu_type })
        .where("id", "=", current.guest.id)
        .execute();
      if (current.guest.name !== wanted.name) notes.push(`plus-one renamed to ${wanted.name}`);
    } else {
      const guest = await getGuest(trx, alone.id);
      const partner = await insertGuest(trx, {
        name: wanted.name,
        menu_type: wanted.menu_type,
        phone: null,
        guest_type: guest.guest_type,
        guest_side: guest.guest_side,
        attends_church: guest.attends_church,
        attends_city_hall: guest.attends_city_hall,
        plus_one: false,
        rsvp_status: guest.rsvp_status,
        table_id: guest.table_id,
        added_by_rsvp: true,
      });
      linkGuestRecords(guest, partner, null);
      await saveGuest(trx, guest);
      await saveGuest(trx, partner);
      notes.push(`brings plus-one ${partner.name}`);
      addedId = partner.id;
    }
  }

  // Whoever is not the holder's partner now stays on the link through the group.
  const holderLinked = await findLinkedGuest(trx, await getGuest(trx, found.holder.id));
  for (const member of invitedMembers(found)) {
    if (member.id === found.holder.id) continue;
    const group = holderLinked?.id === member.id ? null : found.holder.id;
    if (member.rsvp_group_id !== group)
      await trx.updateTable("guests").set({ rsvp_group_id: group }).where("id", "=", member.id).execute();
  }
  return { notes, addedId, removed: current !== null && !keepCurrent };
}

/** Records a guest's answer from their RSVP link; null when the token is unknown. */
export async function respondToInvitation(
  db: DB,
  token: string,
  response: InvitationResponse,
): Promise<Invitation | null> {
  return db.transaction().execute(async (trx) => {
    const found = await findInvitation(trx, token);
    if (!found) return null;
    const invitation = await toInvitation(trx, found);
    if (!invitation.can_change) {
      throw new HttpError(
        409,
        invitation.answered
          ? "Your answer can no longer be changed here. If something has changed, please let the couple know."
          : "The date to answer here has passed. Please let the couple know whether you can come.",
      );
    }
    const invited = invitedMembers(found);
    const invitedIds = new Set(invited.map((guest) => guest.id));
    if (response.coming?.some((id) => !invitedIds.has(id))) throw new HttpError(422, NOT_ON_INVITATION);
    const status = response.status;

    // Coming to at least one place: the party, or a ceremony they are invited to.
    const invitedCeremonies = invitation.places
      .map((place) => place.kind)
      .filter((kind): kind is Ceremony => kind !== "restaurant");
    const comingAnywhere =
      status === "yes" ||
      invitedCeremonies.some((ceremony) => (response.ceremonies[ceremony] ?? response.status) === "yes");
    // Left out, everyone on the invitation comes; an answer of no everywhere means nobody does.
    const wanted = new Set(response.coming ?? invitedIds);
    const coming = comingAnywhere ? invited.filter((guest) => wanted.has(guest.id)) : [];
    const away = invited.filter((guest) => !coming.includes(guest));
    if (response.plus_one && coming.length > 1) throw new HttpError(422, PLUS_ONE_ONLY_ALONE);

    const before = await snapshot(trx, guestRefs(found.members.map((guest) => guest.id)));
    // Nobody comes along with someone who doesn't come. A plus-one and
    // children come with them to every place they said yes to.
    const companions = await arrangeCompanions(trx, found, coming, away, response.plus_one);
    const after = (await findInvitation(trx, token))!;
    const ids = after.members.map((guest) => guest.id);

    for (const member of after.members) {
      const menu = response.menus[String(member.id)];
      if (menu) await trx.updateTable("guests").set({ menu_type: menu }).where("id", "=", member.id).execute();
    }
    // The children are counted once, on the first guest who comes (the holder when they do).
    const answeredChildren = coming.length
      ? changedChildMenus(invitation.children_menus, response.children, response.children_menus)
      : [];
    const children = answeredChildren ?? invitation.children_menus;
    // Two who answered apart and come together again may have too many between them.
    ensureChildrenFit(children.length);
    await trx.updateTable("guests").set({ children_count: 0, children_menus: null }).where("id", "in", ids).execute();
    if (coming.length && children.length) {
      await trx
        .updateTable("guests")
        .set({ children_count: children.length, children_menus: menusColumn(children.length, children) })
        .where("id", "=", coming[0].id)
        .execute();
    }
    // Their message to the couple is kept on the guest who holds the link.
    const messageChanged = response.message !== undefined && response.message !== found.holder.rsvp_message;
    if (messageChanged) {
      await trx
        .updateTable("guests")
        .set({ rsvp_message: response.message ?? null })
        .where("id", "=", found.holder.id)
        .execute();
    }
    // Each answers for themselves; a plus-one shares the answer of their guest.
    for (const guest of coming) await applyRsvp(trx, await getGuest(trx, guest.id), status);
    for (const guest of away) await applyRsvp(trx, await getGuest(trx, guest.id), "no");
    await trx.updateTable("guests").set({ rsvp_responded_at: Date.now() }).where("id", "in", ids).execute();

    // Each ceremony on the invitation gets its own answer (the party's when none is given);
    // whoever doesn't come answers no.
    const final = (await findInvitation(trx, token))!;
    const companionIds = new Set(coming.map((guest) => guest.id));
    const plusOne = rsvpPlusOne(final);
    if (plusOne) companionIds.add(plusOne.guest.id);
    const invitedPlaces = new Set((await toInvitation(trx, final)).places.map((place) => place.kind));
    for (const ceremony of CEREMONIES) {
      if (!invitedPlaces.has(ceremony)) continue;
      const answer: CeremonyAnswer = response.ceremonies[ceremony] ?? status;
      const attending = final.members.filter((guest) => guest[CEREMONY_COLUMN[ceremony]]);
      for (const [value, group] of [
        [answer, attending.filter((guest) => companionIds.has(guest.id))],
        ["no", attending.filter((guest) => !companionIds.has(guest.id))],
      ] as const) {
        if (!group.length) continue;
        await trx
          .updateTable("guests")
          .set({ [CEREMONY_ANSWER_COLUMN[ceremony]]: value })
          .where(
            "id",
            "in",
            group.map((guest) => guest.id),
          )
          .execute();
      }
    }

    const subject = coming[0] ?? found.holder;
    const answer = !coming.length ? "can't attend" : status === "yes" ? "will attend" : "will attend the ceremony only";
    const notes = [
      answeredChildren?.length
        ? `${answeredChildren.length} ${answeredChildren.length === 1 ? "child" : "children"}`
        : null,
      ...(coming.length ? away.map((guest) => `${guest.name} can't attend`) : []),
      ...companions.notes,
      messageChanged ? (response.message ? "left a message" : "removed their message") : null,
    ].filter(Boolean);
    const summary = `${subject.name} replied through their RSVP link: ${answer}${notes.map((note) => `; ${note}`).join("")}`;
    await recordGuestChange(trx, "update", before, [companions.addedId], found.holder.id, summary);
    if (companions.removed) await forgetGoneGuests(trx, currentEventId());
    return toInvitation(trx, (await findInvitation(trx, token))!);
  });
}
