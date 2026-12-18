import { z } from "zod";

import type { DB } from "@/lib/db";
import type { UserRole } from "@/lib/db/types";
import { HttpError } from "@/lib/errors";

import { getDummyHash, hashPassword, needsRehash, verifyPassword } from "./password";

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

export async function createUser(db: DB, username: string, password: string, role: UserRole = "editor"): Promise<PublicUser> {
  const name = usernameSchema.parse(username);
  const passwordHash = await hashPassword(passwordSchema.parse(password));
  const existing = await db.selectFrom("users").select("id").where("username", "=", name).executeTakeFirst();
  if (existing) throw new HttpError(409, `User "${name}" already exists`);
  return db
    .insertInto("users")
    .values({ username: name, password_hash: passwordHash, created_at: Date.now(), role: parseRole(role) })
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

export async function deleteUser(db: DB, username: string): Promise<void> {
  const name = usernameSchema.parse(username);
  const result = await db.deleteFrom("users").where("username", "=", name).executeTakeFirst();
  if (!Number(result.numDeletedRows)) throw new HttpError(404, `User "${name}" not found`);
}

export async function listUsers(db: DB) {
  const rows = await db.selectFrom("users").select(["id", "username", "role", "created_at", "last_login_at", "locked_until"]).orderBy("username").execute();
  return rows.map((row) => ({
    id: row.id,
    username: row.username,
    role: row.role,
    createdAt: new Date(Number(row.created_at)),
    lastLoginAt: row.last_login_at == null ? null : new Date(Number(row.last_login_at)),
    locked: row.locked_until != null && Number(row.locked_until) > Date.now(),
  }));
}

const INVALID = "Incorrect username or password";

/**
 * Checks a username and password. After MAX_FAILED_LOGINS wrong passwords
 * the account is locked for LOCKOUT_MS. Unknown usernames take as long as
 * known ones, and get the same message, so they can't be told apart.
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

  const now = Date.now();
  if (user.locked_until != null && Number(user.locked_until) > now) {
    const minutes = Math.ceil((Number(user.locked_until) - now) / 60_000);
    throw new HttpError(429, `Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`);
  }

  if (!(await verifyPassword(password, user.password_hash))) {
    const failures = user.failed_logins + 1;
    const locked = failures >= MAX_FAILED_LOGINS;
    await db
      .updateTable("users")
      .set({ failed_logins: locked ? 0 : failures, locked_until: locked ? now + LOCKOUT_MS : null })
      .where("id", "=", user.id)
      .execute();
    throw new HttpError(401, INVALID);
  }

  await db
    .updateTable("users")
    .set({
      failed_logins: 0,
      locked_until: null,
      last_login_at: now,
      // Upgrade old hashes transparently when parameters are raised.
      ...(needsRehash(user.password_hash) ? { password_hash: await hashPassword(password) } : {}),
    })
    .where("id", "=", user.id)
    .execute();
  return { id: user.id, username: user.username, role: user.role };
}
