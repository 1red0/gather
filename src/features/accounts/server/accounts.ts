import { refuse } from "@/shared/errors";
import { currentActor } from "@/server/actor";
import { hashPassword } from "@/server/auth/password";
import { setEmail } from "@/server/auth/identities";
import { setPassword } from "@/server/auth/change-password";
import { TEMP_PASSWORD_MS, temporaryPassword } from "@/server/auth/temporary-password";
import { usernameSchema } from "@/server/auth/identity-fields";
import type { DB } from "@/server/db";
import type { Account, AccountPassword } from "@/shared/domain/accounts";
import type { UserRole } from "@/shared/domain/enums";
import { usualBudget } from "@/shared/domain/members";
import type { SettledWeddings } from "@/shared/domain/own-account";

import { leaveWeddingTo } from "@/features/weddings/server/hand-over";
import { leftWithoutAdmin } from "../model/left-without-admin";

/*
 * Every account there is, whichever weddings it is in, for the master account
 * alone, which also lets them into any wedding from here. Receipts and handing a
 * wedding over stay with its Members page (features/weddings/server/members.ts).
 */

function requireMaster(): void {
  if (!currentActor().master) throw refuse(403, "masterOnlyAccounts");
}

const millis = (value: number | string | null) => (value === null ? null : Number(value));

export async function listAccounts(db: DB): Promise<Account[]> {
  requireMaster();
  const users = await db
    .selectFrom("users")
    .select([
      "id",
      "username",
      "email",
      "master",
      "created_at",
      "last_login_at",
      "temp_password_expires_at",
      "wedding_limit",
      "blocked_at",
    ])
    .orderBy("username")
    .execute();
  const memberships = await db
    .selectFrom("event_members")
    .innerJoin("events", "events.id", "event_members.event_id")
    .select(["events.id", "events.name", "events.created_by", "event_members.user_id", "event_members.role"])
    .orderBy("event_members.id")
    .execute();
  const google = new Set(
    (await db.selectFrom("user_identities").select("user_id").execute()).map(({ user_id }) => user_id),
  );
  const weddings = Map.groupBy(memberships, ({ user_id }) => user_id);
  return users.map((user) => ({
    id: user.id,
    username: user.username,
    email: user.email,
    google: google.has(user.id),
    master: Boolean(user.master),
    created_at: Number(user.created_at),
    last_login_at: millis(user.last_login_at),
    temp_password_expires_at: millis(user.temp_password_expires_at),
    wedding_limit: user.wedding_limit,
    blocked_at: millis(user.blocked_at),
    weddings: (weddings.get(user.id) ?? []).map(({ id, name, role, created_by }) => ({
      id,
      name,
      role,
      owner: created_by === user.id,
    })),
  }));
}

async function findAccount(db: DB, id: number): Promise<Account> {
  const account = (await listAccounts(db)).find((other) => other.id === id);
  if (!account) throw refuse(404, "accountNotFound");
  return account;
}

/** Makes an account in no wedding yet, with a temporary password that only this answer tells. */
export async function createAccount(db: DB, input: string): Promise<AccountPassword> {
  requireMaster();
  const username = usernameSchema.parse(input);
  const password = temporaryPassword();
  const now = Date.now();
  const created = await db
    .insertInto("users")
    .values({
      username,
      password_hash: await hashPassword(password),
      temp_password_expires_at: now + TEMP_PASSWORD_MS,
      created_at: now,
      role: "viewer",
    })
    .onConflict((conflict) => conflict.doNothing())
    .returning("id")
    .executeTakeFirst();
  if (!created) throw refuse(409, "usernameHasAccount");
  return { account: await findAccount(db, created.id), password };
}

/** Fills in, corrects or removes anyone's email. */
export async function changeAccountEmail(db: DB, id: number, email: string | null): Promise<Account> {
  requireMaster();
  await findAccount(db, id);
  await setEmail(db, id, email);
  return findAccount(db, id);
}

/** Lets an account own more or fewer weddings than usual; null for the usual limit. Those it has stay. */
export async function changeWeddingLimit(db: DB, id: number, wedding_limit: number | null): Promise<Account> {
  requireMaster();
  if ((await findAccount(db, id)).master) throw refuse(409, "masterHasNoLimit");
  await db.updateTable("users").set({ wedding_limit }).where("id", "=", id).execute();
  return findAccount(db, id);
}

/** Replaces anyone's password with a temporary one signs them out everywhere and unlinks their Google account. */
export async function resetAccountPassword(db: DB, id: number): Promise<AccountPassword> {
  requireMaster();
  if (id === currentActor().userId) throw refuse(409, "ownPasswordInSettings");
  const { username } = await findAccount(db, id);
  const password = temporaryPassword();
  await setPassword(db, username, password, { expiresAt: Date.now() + TEMP_PASSWORD_MS });
  return { account: await findAccount(db, id), password };
}

/**
 * Keeps an account's person out, or lets them back in. Blocking signs them out
 * everywhere and cancels the invitations they made, which could let them in
 * again under another name. Their weddings and their place in them stay.
 */
export async function setBlocked(db: DB, id: number, blocked: boolean): Promise<Account> {
  requireMaster();
  if ((await findAccount(db, id)).master) throw refuse(409, "masterNotBlocked");
  await db.transaction().execute(async (trx) => {
    await trx
      .updateTable("users")
      .set({ blocked_at: blocked ? Date.now() : null })
      .where("id", "=", id)
      .execute();
    if (!blocked) return;
    await trx.deleteFrom("sessions").where("user_id", "=", id).execute();
    await trx.deleteFrom("event_invites").where("created_by", "=", id).execute();
  });
  return findAccount(db, id);
}

/**
 * Deletes an account. Its weddings stay, with their other members. One that would
 * have nobody to manage it goes to the member named in `leave`, whatever their limit.
 */
export async function deleteAccount(
  db: DB,
  id: number,
  leave: SettledWeddings["leave_weddings"],
): Promise<{ ok: true }> {
  requireMaster();
  if (id === currentActor().userId) throw refuse(409, "ownAccountStays");
  await db.transaction().execute(async (trx) => {
    const accounts = await listAccounts(trx);
    const account = accounts.find((other) => other.id === id);
    if (!account) throw refuse(404, "accountNotFound");
    for (const wedding of leftWithoutAdmin(accounts, account)) {
      const next = leave.find((choice) => choice.id === wedding.id)?.user_id;
      if (next === undefined || !wedding.others.some((other) => other.id === next)) throw refuse(409, "needsNewAdmin");
      await leaveWeddingTo(trx, wedding.id, next);
    }
    await trx.deleteFrom("users").where("id", "=", id).execute();
  });
  return { ok: true };
}

/** The account, for a change of its access to a wedding: the owner's never changes. */
async function forAccess(db: DB, id: number, eventId: number): Promise<Account> {
  requireMaster();
  const account = await findAccount(db, id);
  if (!(await db.selectFrom("events").select("id").where("id", "=", eventId).executeTakeFirst()))
    throw refuse(404, "weddingNotFound");
  if (account.weddings.some((wedding) => wedding.id === eventId && wedding.owner)) throw refuse(409, "ownerStaysAdmin");
  return account;
}

/** Lets someone into a wedding, or changes what they may do there. */
export async function giveAccess(db: DB, id: number, eventId: number, role: UserRole): Promise<Account> {
  await forAccess(db, id, eventId);
  await db
    .insertInto("event_members")
    .values({ event_id: eventId, user_id: id, role, budget: usualBudget(role), created_at: Date.now() })
    .onConflict((conflict) => conflict.columns(["user_id", "event_id"]).doUpdateSet({ role }))
    .execute();
  return findAccount(db, id);
}

/** Takes someone out of a wedding. */
export async function takeAccess(db: DB, id: number, eventId: number): Promise<Account> {
  await forAccess(db, id, eventId);
  await db.deleteFrom("event_members").where("user_id", "=", id).where("event_id", "=", eventId).execute();
  return findAccount(db, id);
}
