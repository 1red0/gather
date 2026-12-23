import type { Selectable } from "kysely";
import { z } from "zod";

import type { DB } from "@/lib/db";
import type { UserRole, UsersTable } from "@/lib/db/types";
import { RECEIPT_ACCESS, type ReceiptAccess } from "@/lib/domain/enums";
import { HttpError } from "@/lib/errors";

import { getDummyHash, hashPassword, needsRehash, verifyPassword } from "./password";
import { createSession } from "./session";

export const MAX_FAILED_LOGINS = 5;
export const LOCKOUT_MS = 15 * 60 * 1000;

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{3,64}$/, "Username must be 3-64 characters: letters, digits, dot, dash or underscore");

export const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters")
  .max(256, "Password must be at most 256 characters");

export const USER_ROLES: readonly UserRole[] = ["editor", "viewer"];
export type { UserRole };

export interface PublicUser {
  id: number;
  username: string;
  /** "viewer" accounts (the godparents') can see everything but change nothing. */
  role: UserRole;
}

export function parseRole(value: string): UserRole {
  if (!USER_ROLES.includes(value as UserRole)) throw new HttpError(422, `Role must be one of: ${USER_ROLES.join(", ")}`);
  return value as UserRole;
}

/** Creates an account. The first one is the couple's own, so it may see and add receipts. */
export async function createUser(db: DB, username: string, password: string, role: UserRole = "editor"): Promise<PublicUser> {
  const name = usernameSchema.parse(username);
  const passwordHash = await hashPassword(passwordSchema.parse(password));
  const existing = await db.selectFrom("users").select("id").where("username", "=", name).executeTakeFirst();
  if (existing) throw new HttpError(409, `User "${name}" already exists`);
  const first = !(await db.selectFrom("users").select("id").limit(1).executeTakeFirst());
  const receipts = first && role === "editor" ? "manage" : "none";
  return db
    .insertInto("users")
    .values({ username: name, password_hash: passwordHash, created_at: Date.now(), role: parseRole(role), receipts })
    .returning(["id", "username", "role"])
    .executeTakeFirstOrThrow();
}

/** Sets a new password, clears any lockout and signs the user out everywhere. */
export async function setPassword(db: DB, username: string, password: string): Promise<void> {
  const name = usernameSchema.parse(username);
  const passwordHash = await hashPassword(passwordSchema.parse(password));
  await db.transaction().execute(async (trx) => {
    const user = await trx.selectFrom("users").select("id").where("username", "=", name).executeTakeFirst();
    if (!user) throw new HttpError(404, `User "${name}" not found`);
    await trx
      .updateTable("users")
      .set({ password_hash: passwordHash, failed_logins: 0, locked_until: null })
      .where("id", "=", user.id)
      .execute();
    await trx.deleteFrom("sessions").where("user_id", "=", user.id).execute();
  });
}

/** Makes an account view-only ("viewer") or gives it full access ("editor"). */
export async function setRole(db: DB, username: string, role: UserRole): Promise<void> {
  const name = usernameSchema.parse(username);
  const result = await db.updateTable("users").set({ role: parseRole(role) }).where("username", "=", name).executeTakeFirst();
  if (!Number(result.numUpdatedRows)) throw new HttpError(404, `User "${name}" not found`);
}

/** Lets an account see receipts, add and remove them too, or neither. */
export async function setReceiptAccess(db: DB, username: string, access: ReceiptAccess): Promise<void> {
  const name = usernameSchema.parse(username);
  if (!RECEIPT_ACCESS.includes(access)) throw new HttpError(422, `Receipts must be one of: ${RECEIPT_ACCESS.join(", ")}`);
  const result = await db.updateTable("users").set({ receipts: access }).where("username", "=", name).executeTakeFirst();
  if (!Number(result.numUpdatedRows)) throw new HttpError(404, `User "${name}" not found`);
}

export async function deleteUser(db: DB, username: string): Promise<void> {
  const name = usernameSchema.parse(username);
  const result = await db.deleteFrom("users").where("username", "=", name).executeTakeFirst();
  if (!Number(result.numDeletedRows)) throw new HttpError(404, `User "${name}" not found`);
}

export async function listUsers(db: DB) {
  const rows = await db.selectFrom("users").select(["id", "username", "role", "receipts", "created_at", "last_login_at", "locked_until"]).orderBy("username").execute();
  return rows.map((row) => ({
    id: row.id,
    username: row.username,
    role: row.role,
    receipts: row.receipts,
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
  if (await verifyPassword(password, user.password_hash)) return;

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
  return { id: user.id, username: user.username, role: user.role };
}

export const WRONG_CURRENT_PASSWORD = "Current password is incorrect";

/**
 * Changes a signed-in user's own password, once they prove they know the
 * current one. Every session of the account ends; the new one returned here
 * keeps the browser that made the change signed in.
 */
export async function changeOwnPassword(
  db: DB,
  userId: number,
  currentPassword: string,
  newPassword: string,
): Promise<{ token: string; expiresAt: number }> {
  passwordSchema.parse(newPassword);
  const user = await db.selectFrom("users").selectAll().where("id", "=", userId).executeTakeFirst();
  if (!user) throw new HttpError(401, "Authentication required");
  // Not a 401: the session is fine, and a 401 would send the browser to the login page.
  await checkPassword(db, user, currentPassword, new HttpError(422, WRONG_CURRENT_PASSWORD));
  if (newPassword.normalize("NFKC") === currentPassword.normalize("NFKC")) {
    throw new HttpError(422, "The new password must be different from the current one");
  }
  await setPassword(db, user.username, newPassword);
  return createSession(db, user.id);
}
