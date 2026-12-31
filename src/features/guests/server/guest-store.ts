import type { Kysely, Updateable } from "kysely";

import type { Database } from "@/server/db";
import type { GuestsTable } from "@/server/db/tables/guests";
import {
  childMenusFor,
  isCoupleType,
  requiresConfirmedRsvp,
  type ChildMenu,
  type GuestType,
} from "@/shared/domain/enums";
import type { RefusalCode } from "@/shared/domain/refusals";
import { refuse } from "@/shared/errors";

import { toGuest, type Guest } from "./guest-model";

/** The database, or the transaction a change runs in. */
export type Executor = Kysely<Database>;

export async function findGuest(db: Executor, id: number): Promise<Guest | null> {
  const row = await db.selectFrom("guests").selectAll().where("id", "=", id).executeTakeFirst();
  return row ? toGuest(row) : null;
}

export async function getGuest(db: Executor, id: number, missing: RefusalCode = "guestNotFound"): Promise<Guest> {
  const guest = await findGuest(db, id);
  if (!guest) throw refuse(404, missing);
  return guest;
}

/** The guest whose `partner_id` points at this guest, if any. */
export async function findPartnerOwner(db: Executor, guestId: number): Promise<Guest | null> {
  const row = await db.selectFrom("guests").selectAll().where("partner_id", "=", guestId).executeTakeFirst();
  return row ? toGuest(row) : null;
}

/** The guest linked to this one in either direction. */
export const findLinkedGuest = (db: Executor, guest: Guest): Promise<Guest | null> =>
  guest.partner_id !== null ? findGuest(db, guest.partner_id) : findPartnerOwner(db, guest.id);

/** Booleans as both databases store them. */
export const bit = (value: boolean) => (value ? 1 : 0);

/** Stored form of the children's menus: one per child, null without children. */
export const childrenColumns = (menus: readonly ChildMenu[]) => ({
  children_count: menus.length,
  children_menus: menus.length ? JSON.stringify(menus) : null,
});

/** Changes some columns of these guests. */
export async function setOnGuests(db: Executor, ids: number[], values: Updateable<GuestsTable>): Promise<void> {
  if (ids.length) await db.updateTable("guests").set(values).where("id", "in", ids).execute();
}

/** What a new guest starts with; the rest is set by linking and answering. */
export type NewGuest = Pick<
  Guest,
  | "name"
  | "guest_type"
  | "guest_side"
  | "phone"
  | "menu_type"
  | "plus_one"
  | "rsvp_status"
  | "table_id"
  | "attends_church"
  | "attends_city_hall"
> &
  Partial<Pick<Guest, "gift_amount" | "gift_amount_eur" | "children_menus" | "added_by_rsvp" | "diet" | "notes">>;

export async function insertGuest(db: Executor, values: NewGuest): Promise<Guest> {
  const row = await db
    .insertInto("guests")
    .values({
      ...values,
      ...childrenColumns(values.children_menus ?? []),
      partner_id: null,
      plus_one: bit(values.plus_one),
      attends_church: bit(values.attends_church),
      attends_city_hall: bit(values.attends_city_hall),
      added_by_rsvp: bit(values.added_by_rsvp ?? false),
    })
    .returningAll()
    .executeTakeFirstOrThrow();
  return toGuest(row);
}

export async function saveGuest(db: Executor, guest: Guest): Promise<void> {
  // The RSVP link fields are managed by their own functions (rsvp/).
  const { id, rsvp_token, rsvp_responded_at, rsvp_by_link, rsvp_sent, rsvp_message, rsvp_group_id, ...values } = guest;
  // The couple and godparents are at both ceremonies whatever was asked.
  const special = requiresConfirmedRsvp(values.guest_type);
  const [church, cityHall] = [values.attends_church || special, values.attends_city_hall || special];
  await setOnGuests(db, [id], {
    ...values,
    ...childrenColumns(childMenusFor(values.children_count, values.children_menus)),
    plus_one: bit(values.plus_one),
    added_by_rsvp: bit(values.added_by_rsvp),
    attends_church: bit(church),
    attends_city_hall: bit(cityHall),
    // An answer only stands while the guest is invited to that ceremony.
    church_answer: church ? values.church_answer : null,
    city_hall_answer: cityHall ? values.city_hall_answer : null,
  });
}

/** Takes these guests off the RSVP link they answered on apart from their pair. */
export async function leaveRsvpGroups(db: Executor, ids: number[]): Promise<void> {
  await db
    .updateTable("guests")
    .set({ rsvp_group_id: null })
    .where("id", "in", ids)
    .where("rsvp_group_id", "is not", null)
    .execute();
}

/** Refuses a second bride or groom. */
export async function ensureUniqueCoupleType(db: Executor, type: GuestType, exceptId?: number): Promise<void> {
  if (!isCoupleType(type)) return;
  const others = await db.selectFrom("guests").select("id").where("guest_type", "=", type).execute();
  if (others.some(({ id }) => id !== exceptId)) throw refuse(409, "onlyOneOfType", { type });
}

/** The wedding party table, which ensureWeddingPartyTable() has made sure there is. */
export async function getWeddingPartyTableId(db: Executor): Promise<number> {
  const table = await db
    .selectFrom("tables")
    .select("id")
    .where("table_type", "=", "wedding_party")
    .executeTakeFirstOrThrow();
  return table.id;
}
