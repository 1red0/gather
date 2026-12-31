import {
  BUDGET_ACCESS,
  type BudgetAccess,
  RECEIPT_ACCESS,
  type ReceiptAccess,
  USER_ROLES,
  type UserRole,
} from "@/shared/domain/enums";
import { type MemberChange, budgetOf, receiptsOf } from "@/shared/domain/members";
import { HttpError } from "@/shared/errors";

import type { DB } from "../db";
import { usernameSchema } from "./identity-fields";

export function parseRole(value: string): UserRole {
  if (!USER_ROLES.includes(value as UserRole))
    throw new HttpError(422, `Role must be one of: ${USER_ROLES.join(", ")}`);
  return value as UserRole;
}

/** Who can let a member do more in a wedding: its owner or, without one, its first admin. */
export async function whoToAsk(db: DB, eventId: number): Promise<string | null> {
  const admin = await db
    .selectFrom("event_members")
    .innerJoin("events", "events.id", "event_members.event_id")
    .innerJoin("users", "users.id", "event_members.user_id")
    .select("users.username")
    .where("event_members.event_id", "=", eventId)
    .where("event_members.role", "=", "admin")
    .where("users.blocked_at", "is", null)
    .orderBy((eb) => eb.case().when("events.created_by", "=", eb.ref("users.id")).then(0).else(1).end())
    .orderBy("event_members.id")
    .limit(1)
    .executeTakeFirst();
  return admin?.username ?? null;
}

/** The wedding the command-line scripts are about: the oldest there is. */
export async function firstEventId(db: DB): Promise<number> {
  const id = await oldestEvent(db);
  if (id === undefined) throw new HttpError(404, "There is no wedding yet: sign in to the app and create one");
  return id;
}

export const oldestEvent = async (db: DB) =>
  (await db.selectFrom("events").select("id").orderBy("id").limit(1).executeTakeFirst())?.id;

/** How many weddings an account can open: those it is part of, and the master account all of them. */
export async function countEvents(db: DB, userId: number, master = false): Promise<number> {
  if (master)
    return Number(
      (
        await db
          .selectFrom("events")
          .select((eb) => eb.fn.countAll().as("total"))
          .executeTakeFirstOrThrow()
      ).total,
    );
  const row = await db
    .selectFrom("event_members")
    .select((eb) => eb.fn.countAll().as("total"))
    .where("user_id", "=", userId)
    .executeTakeFirstOrThrow();
  return Number(row.total);
}

/** Changes an account's membership of the first wedding. */
async function updateMembership(db: DB, username: string, change: MemberChange): Promise<void> {
  const name = usernameSchema.parse(username);
  const result = await db
    .updateTable("event_members")
    .set(change)
    .where("event_id", "=", await firstEventId(db))
    .where("user_id", "in", (eb) => eb.selectFrom("users").select("users.id").where("username", "=", name))
    .executeTakeFirst();
  if (!Number(result.numUpdatedRows)) throw new HttpError(404, `User "${name}" not found`);
}

/** Changes what an account may do (see USER_ROLES). */
export async function setRole(db: DB, username: string, role: UserRole): Promise<void> {
  await updateMembership(db, username, { role: parseRole(role) });
}

/** Lets an account see receipts, add and remove them too, or neither. */
export async function setReceiptAccess(db: DB, username: string, access: ReceiptAccess): Promise<void> {
  if (!RECEIPT_ACCESS.includes(access))
    throw new HttpError(422, `Receipts must be one of: ${RECEIPT_ACCESS.join(", ")}`);
  await updateMembership(db, username, { receipts: access });
}

/** Lets an account see the budget and the gifts, or not. */
export async function setBudgetAccess(db: DB, username: string, access: BudgetAccess): Promise<void> {
  if (!BUDGET_ACCESS.includes(access)) throw new HttpError(422, `Budget must be one of: ${BUDGET_ACCESS.join(", ")}`);
  await updateMembership(db, username, { budget: access });
}

/** Takes back the offer to own a wedding, whoever has it. */
export async function dropOffers(db: DB, eventId: number): Promise<void> {
  await db.updateTable("event_members").set({ offered_at: null }).where("event_id", "=", eventId).execute();
}

/** Makes a member of a wedding its owner, and so one of its admins; the owner before stays an admin. */
export async function giveWedding(db: DB, eventId: number, userId: number): Promise<void> {
  await db.updateTable("events").set({ created_by: userId }).where("id", "=", eventId).execute();
  await db
    .updateTable("event_members")
    .set({ role: "admin" })
    .where("event_id", "=", eventId)
    .where("user_id", "=", userId)
    .execute();
  await dropOffers(db, eventId);
}

/** Hands the first wedding over to one of its members, for an owner who can't do it from the app. */
export async function setOwner(db: DB, username: string): Promise<void> {
  const name = usernameSchema.parse(username);
  const eventId = await firstEventId(db);
  await db.transaction().execute(async (trx) => {
    const member = await trx
      .selectFrom("event_members")
      .innerJoin("users", "users.id", "event_members.user_id")
      .select("users.id")
      .where("event_id", "=", eventId)
      .where("username", "=", name)
      .executeTakeFirst();
    if (!member) throw new HttpError(404, `User "${name}" not found`);
    await giveWedding(trx, eventId, member.id);
  });
}

/** The members of the first wedding. */
export async function listUsers(db: DB) {
  const rows = await db
    .selectFrom("event_members")
    .innerJoin("users", "users.id", "event_members.user_id")
    .select([
      "users.id",
      "username",
      "event_members.role",
      "event_members.receipts",
      "event_members.budget",
      "users.created_at",
      "last_login_at",
      "locked_until",
    ])
    .where("event_id", "=", await firstEventId(db))
    .orderBy("username")
    .execute();
  return rows.map((row) => ({
    id: row.id,
    username: row.username,
    role: row.role,
    receipts: receiptsOf(row),
    budget: budgetOf(row),
    createdAt: new Date(Number(row.created_at)),
    lastLoginAt: row.last_login_at == null ? null : new Date(Number(row.last_login_at)),
    locked: row.locked_until != null && Number(row.locked_until) > Date.now(),
  }));
}
