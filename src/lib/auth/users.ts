import { randomInt } from "node:crypto";

import type { Selectable } from "kysely";
import { z } from "zod";

import type { DB } from "@/lib/db";
import { acrossEvents } from "@/lib/db/event-scope";
import type { UsersTable } from "@/lib/db/types";
import { RECEIPT_ACCESS, USER_ROLES, type ReceiptAccess, type UserRole } from "@/lib/domain/enums";
import { receiptsOf } from "@/lib/domain/members";
import { HttpError, isUniqueViolation } from "@/lib/errors";
import { reportError } from "@/lib/monitoring";

import { getDummyHash, hashPassword, needsRehash, verifyPassword } from "./password";
import { passwordSchema } from "./schemas";
import { createSession } from "./session";

export const MAX_FAILED_LOGINS = 5;
export const LOCKOUT_MS = 15 * 60 * 1000;

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{3,64}$/, "Username must be 3-64 characters: letters, digits, dot, dash or underscore");

/** Kept in lower case, so one address can't have two accounts. */
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "Email must be at most 254 characters")
  .pipe(z.email("Enter a valid email address"));

export interface PublicUser {
  id: number;
  username: string;
  /** Present while they still use a temporary password: they must choose their own first. */
  must_change_password?: true;
}

export const BLOCKED_MESSAGE = "This account is blocked. Ask whoever runs the app.";

/** Throws 403 for an account the master account blocked. Only for someone who has shown that it is theirs. */
export function refuseBlocked(user: { blocked_at?: number | string | null }): void {
  if (user.blocked_at != null) throw new HttpError(403, BLOCKED_MESSAGE);
}

/** How long a temporary password works, if it isn't changed sooner. */
export const TEMP_PASSWORD_MS = 30 * 24 * 60 * 60 * 1000;

/** Letters and digits that can't be mistaken for one another when read or typed. */
const CLEAR_CHARACTERS = "abcdefghjkmnpqrstuvwxyz23456789";

/** A password to pass on to someone, e.g. "k7mp-x2qd-9thw-fr4e" (79 random bits). */
export function temporaryPassword(): string {
  const group = () => Array.from({ length: 4 }, () => CLEAR_CHARACTERS[randomInt(CLEAR_CHARACTERS.length)]).join("");
  return [group(), group(), group(), group()].join("-");
}

export const mustChange = (user: {
  temp_password_expires_at?: number | string | null;
}): Pick<PublicUser, "must_change_password"> =>
  user.temp_password_expires_at == null ? {} : { must_change_password: true };

export function parseRole(value: string): UserRole {
  if (!USER_ROLES.includes(value as UserRole))
    throw new HttpError(422, `Role must be one of: ${USER_ROLES.join(", ")}`);
  return value as UserRole;
}

/** The wedding the command-line scripts are about: the oldest there is. */
export async function firstEventId(db: DB): Promise<number> {
  const id = await oldestEvent(db);
  if (id === undefined) throw new HttpError(404, "There is no wedding yet: sign in to the app and create one");
  return id;
}

const oldestEvent = async (db: DB) =>
  (await db.selectFrom("events").select("id").orderBy("id").limit(1).executeTakeFirst())?.id;

/** A wedding for the first account to own, on a server where every wedding was deleted. */
async function newEvent(db: DB): Promise<number> {
  return (
    await db
      .insertInto("events")
      .values({ name: "Nunta", created_by: null, created_at: Date.now() })
      .returning("id")
      .executeTakeFirstOrThrow()
  ).id;
}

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

/** Stores a new account as a member of a wedding; its first member owns it, unless someone does already. */
export async function insertAccount(
  db: DB,
  {
    username,
    password_hash,
    temp_password_expires_at = null,
  }: { username: string; password_hash: string; temp_password_expires_at?: number | null },
  membership: { event_id: number; role: UserRole; receipts?: ReceiptAccess },
): Promise<number> {
  const created_at = Date.now();
  return db.transaction().execute(async (trx) => {
    const { id } = await trx
      .insertInto("users")
      // `role` here is only what the release before weddings would go by, should it come back: the least.
      .values({ username, password_hash, temp_password_expires_at, created_at, role: "viewer" })
      .returning("id")
      .executeTakeFirstOrThrow();
    const others = await trx
      .selectFrom("event_members")
      .select("id")
      .where("event_id", "=", membership.event_id)
      .limit(1)
      .executeTakeFirst();
    await trx
      .insertInto("event_members")
      .values({ ...membership, user_id: id, created_at })
      .execute();
    if (!others)
      await trx
        .updateTable("events")
        .set({ created_by: id })
        .where("id", "=", membership.event_id)
        .where("created_by", "is", null)
        .execute();
    return id;
  });
}

/**
 * Creates an account in a wedding (the first one, unless told otherwise). Its
 * first member is always the admin, whatever role is asked for: someone has to
 * manage the others.
 */
export async function createUser(
  db: DB,
  username: string,
  password: string,
  role: UserRole = "editor",
  eventId?: number,
): Promise<PublicUser & { role: UserRole }> {
  const name = usernameSchema.parse(username);
  const passwordHash = await hashPassword(passwordSchema.parse(password));
  const existing = await db.selectFrom("users").select("id").where("username", "=", name).executeTakeFirst();
  if (existing) throw new HttpError(409, `User "${name}" already exists`);
  const event_id = eventId ?? (await oldestEvent(db)) ?? (await newEvent(db));
  const first = !(await db
    .selectFrom("event_members")
    .select("id")
    .where("event_id", "=", event_id)
    .limit(1)
    .executeTakeFirst());
  const given = first ? "admin" : parseRole(role);
  const id = await insertAccount(db, { username: name, password_hash: passwordHash }, { event_id, role: given });
  return { id, username: name, role: given };
}

export const USERNAME_TAKEN = "This username is taken. Choose another one.";

export const EMAIL_TAKEN = "There is already an account with this email. Sign in to that one instead.";

/** Whether another account than this one has an email. */
export async function emailTaken(db: DB, email: string, userId = 0): Promise<boolean> {
  return Boolean(
    await db.selectFrom("users").select("id").where("email", "=", email).where("id", "!=", userId).executeTakeFirst(),
  );
}

/** Kept in place of a hash for an account that only signs in with Google: no password matches it. */
export const NO_PASSWORD = "none";
export const hasPassword = (user: { password_hash: string }): boolean => user.password_hash !== NO_PASSWORD;

/**
 * Creates an account for someone who signs up by themselves. It is in no
 * wedding: they make their own, or are added to someone's.
 */
export async function signUp(db: DB, username: string, emailAddress: string, password: string): Promise<PublicUser> {
  const name = usernameSchema.parse(username);
  const email = emailSchema.parse(emailAddress);
  return insertSignedUp(db, {
    username: name,
    email,
    password_hash: await hashPassword(passwordSchema.parse(password)),
  });
}

/** Stores an account its person made themselves, in no wedding. */
export async function insertSignedUp(
  db: DB,
  account: { username: string; email: string; password_hash: string },
): Promise<PublicUser> {
  const now = Date.now();
  const created = await db
    .insertInto("users")
    .values({ ...account, created_at: now, last_login_at: now, role: "viewer", signed_up: 1 })
    // Also when two people ask for the same username or email at once.
    .onConflict((conflict) => conflict.doNothing())
    .returning("id")
    .executeTakeFirst();
  if (!created) throw new HttpError(409, (await emailTaken(db, account.email)) ? EMAIL_TAKEN : USERNAME_TAKEN);
  return { id: created.id, username: account.username };
}

/**
 * Changes an account's username, in the history of its weddings too: someone
 * else may take the old one later, and must not seem to have made its changes.
 */
export async function changeUsername(db: DB, userId: number, username: string): Promise<void> {
  const name = usernameSchema.parse(username);
  try {
    await db.transaction().execute(async (trx) => {
      const user = await trx.selectFrom("users").select("username").where("id", "=", userId).executeTakeFirstOrThrow();
      if (user.username === name) return;
      await trx.updateTable("users").set({ username: name }).where("id", "=", userId).execute();
      // Only its name: a visiting master account is in there under a label instead.
      await acrossEvents(trx)
        .updateTable("audit_log")
        .set({ actor: name })
        .where("user_id", "=", userId)
        .where("actor", "=", user.username)
        .execute();
    });
  } catch (error) {
    // The database decides, so two people can't get the same one at once.
    if (isUniqueViolation(error)) throw new HttpError(409, USERNAME_TAKEN);
    throw error;
  }
}

/**
 * Sets a new password, clears any lockout and signs the user out everywhere.
 * With `expiresAt` it is a temporary one, to be changed at the next sign-in.
 * A linked Google account is unlinked, so that a reset shuts out whoever got
 * in; it stays only when people change their own password.
 */
export async function setPassword(
  db: DB,
  username: string,
  password: string,
  expiresAt: number | null = null,
  { keepGoogle = false } = {},
): Promise<void> {
  const name = usernameSchema.parse(username);
  const passwordHash = await hashPassword(passwordSchema.parse(password));
  await db.transaction().execute(async (trx) => {
    const user = await trx.selectFrom("users").select("id").where("username", "=", name).executeTakeFirst();
    if (!user) throw new HttpError(404, `User "${name}" not found`);
    await trx
      .updateTable("users")
      .set({ password_hash: passwordHash, failed_logins: 0, locked_until: null, temp_password_expires_at: expiresAt })
      .where("id", "=", user.id)
      .execute();
    await trx.deleteFrom("sessions").where("user_id", "=", user.id).execute();
    if (!keepGoogle) await trx.deleteFrom("user_identities").where("user_id", "=", user.id).execute();
  });
}

/** Changes an account's membership of the first wedding. */
async function updateMembership(
  db: DB,
  username: string,
  change: { role: UserRole } | { receipts: ReceiptAccess },
): Promise<void> {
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

/** Makes a member of a wedding its owner, and so one of its admins; the owner before stays an admin. */
export async function giveWedding(db: DB, eventId: number, userId: number): Promise<void> {
  await db.updateTable("events").set({ created_by: userId }).where("id", "=", eventId).execute();
  await db
    .updateTable("event_members")
    .set({ role: "admin" })
    .where("event_id", "=", eventId)
    .where("user_id", "=", userId)
    .execute();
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

/**
 * Makes an account the master one when there is none yet: whoever signs in
 * first on a new server. Signing in never fails because of it (two people at
 * once, or a preview whose database lacks the column).
 */
export async function claimMaster(db: DB, userId: number): Promise<void> {
  try {
    await db
      .updateTable("users")
      .set({ master: 1 })
      .where("id", "=", userId)
      .where((eb) =>
        eb.not(eb.exists(eb.selectFrom("users as other").select("other.id").where("other.master", "=", 1))),
      )
      .execute();
  } catch (error) {
    reportError("Could not check for a master account", error);
  }
}

/** Makes another account the master one, in place of the one there is. It is unblocked, or nobody could be the master. */
export async function setMaster(db: DB, username: string): Promise<void> {
  const name = usernameSchema.parse(username);
  await db.transaction().execute(async (trx) => {
    await trx.updateTable("users").set({ master: 0 }).where("master", "=", 1).execute();
    const result = await trx
      .updateTable("users")
      .set({ master: 1, blocked_at: null })
      .where("username", "=", name)
      .executeTakeFirst();
    if (!Number(result.numUpdatedRows)) throw new HttpError(404, `User "${name}" not found`);
  });
}

export async function deleteUser(db: DB, username: string): Promise<void> {
  const name = usernameSchema.parse(username);
  // Without a master account the next person to sign in, whoever that is, would become it.
  const master = await db
    .selectFrom("users")
    .select("id")
    .where("username", "=", name)
    .where("master", "=", 1)
    .executeTakeFirst();
  if (master)
    throw new HttpError(
      409,
      `"${name}" is the master account: make another one that first (pnpm user:master <username>)`,
    );
  const result = await db.deleteFrom("users").where("username", "=", name).executeTakeFirst();
  if (!Number(result.numDeletedRows)) throw new HttpError(404, `User "${name}" not found`);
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
    createdAt: new Date(Number(row.created_at)),
    lastLoginAt: row.last_login_at == null ? null : new Date(Number(row.last_login_at)),
    locked: row.locked_until != null && Number(row.locked_until) > Date.now(),
  }));
}

const INVALID = "Incorrect username or password";

/**
 * Checks a known user's password. After MAX_FAILED_LOGINS wrong ones in a
 * row the account is locked for LOCKOUT_MS, and even the right one is
 * refused (429). Throws `wrong` when the password doesn't match.
 */
async function checkPassword(db: DB, user: Selectable<UsersTable>, password: string, wrong: HttpError): Promise<void> {
  const now = Date.now();
  if (user.locked_until != null && Number(user.locked_until) > now) {
    const minutes = Math.ceil((Number(user.locked_until) - now) / 60_000);
    throw new HttpError(429, `Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`);
  }
  // Without a password it takes as long as a wrong one, so it can't be told apart.
  if (await verifyPassword(password, hasPassword(user) ? user.password_hash : await getDummyHash())) return;

  const failures = user.failed_logins + 1;
  const locked = failures >= MAX_FAILED_LOGINS;
  await db
    .updateTable("users")
    .set({ failed_logins: locked ? 0 : failures, locked_until: locked ? now + LOCKOUT_MS : null })
    .where("id", "=", user.id)
    .execute();
  throw wrong;
}

/**
 * Checks a username and password (see checkPassword() for the lockout).
 * Unknown usernames take as long as known ones, and get the same message,
 * so they can't be told apart.
 */
export async function authenticate(db: DB, username: string, password: string): Promise<PublicUser> {
  const parsedName = usernameSchema.safeParse(username);
  const user = parsedName.success
    ? await db.selectFrom("users").selectAll().where("username", "=", parsedName.data).executeTakeFirst()
    : undefined;

  if (!user) {
    await verifyPassword(password, await getDummyHash());
    throw new HttpError(401, INVALID);
  }

  await checkPassword(db, user, password, new HttpError(401, INVALID));
  // Both only said to someone who knows the password.
  refuseBlocked(user);
  if (user.temp_password_expires_at != null && Number(user.temp_password_expires_at) <= Date.now()) {
    throw new HttpError(403, "This temporary password has expired. Ask for a new one.");
  }

  await db
    .updateTable("users")
    .set({
      failed_logins: 0,
      locked_until: null,
      last_login_at: Date.now(),
      // Upgrade old hashes transparently when parameters are raised.
      ...(needsRehash(user.password_hash) ? { password_hash: await hashPassword(password) } : {}),
    })
    .where("id", "=", user.id)
    .execute();
  return { id: user.id, username: user.username, ...mustChange(user) };
}

export const WRONG_CURRENT_PASSWORD = "Current password is incorrect";

/** Asks a signed-in user for their password again, before something that would let another person in. */
export async function confirmPassword(db: DB, userId: number, password: string): Promise<void> {
  const user = await db.selectFrom("users").selectAll().where("id", "=", userId).executeTakeFirstOrThrow();
  // Not a 401: the session is fine, and a 401 would send the browser to the login page.
  await checkPassword(db, user, password, new HttpError(422, WRONG_CURRENT_PASSWORD));
}

/**
 * Changes a signed-in user's own password, once they prove they know the
 * current one. Someone with a temporary password has just typed it to sign
 * in, so they only choose the new one. Someone who has none yet, because they
 * sign in with Google, must have just done that again (`confirmed`): a browser
 * left signed in is not enough to add a password. Every session of the account ends; the
 * new one returned here keeps the browser that made the change signed in, with
 * the same wedding open.
 */
export async function changeOwnPassword(
  db: DB,
  userId: number,
  currentPassword: string | undefined,
  newPassword: string,
  eventId: number | null,
  confirmed = false,
): Promise<{ token: string; expiresAt: number }> {
  passwordSchema.parse(newPassword);
  const user = await db.selectFrom("users").selectAll().where("id", "=", userId).executeTakeFirst();
  if (!user) throw new HttpError(401, "Authentication required");
  // Not a 401: the session is fine, and a 401 would send the browser to the login page.
  if (!hasPassword(user)) {
    if (!confirmed) throw new HttpError(409, "Confirm with Google that it's you, then choose a password");
  } else if (user.temp_password_expires_at == null || currentPassword !== undefined) {
    await checkPassword(db, user, currentPassword ?? "", new HttpError(422, WRONG_CURRENT_PASSWORD));
  }
  if (await verifyPassword(newPassword, user.password_hash)) {
    throw new HttpError(422, "The new password must be different from the current one");
  }
  await setPassword(db, user.username, newPassword, null, { keepGoogle: true });
  return createSession(db, user.id, eventId);
}
