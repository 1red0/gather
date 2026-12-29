import type { Selectable } from "kysely";

import { HttpError } from "@/shared/errors";

import type { DB } from "../db";
import type { UsersTable } from "../db/tables/accounts";
import { usernameSchema } from "./identity-fields";
import { getDummyHash, hashPassword, needsRehash, verifyPassword } from "./password";
import { mustChange, type PublicUser } from "./temporary-password";

export const MAX_FAILED_LOGINS = 5;

export const LOCKOUT_MS = 15 * 60 * 1000;

export const BLOCKED_MESSAGE = "This account is blocked. Ask whoever runs the app.";

/** Throws 403 for an account the master account blocked. Only for someone who has shown that it is theirs. */
export function refuseBlocked(user: { blocked_at?: number | string | null }): void {
  if (user.blocked_at != null) throw new HttpError(403, BLOCKED_MESSAGE);
}

/** Kept in place of a hash for an account that only signs in with Google: no password matches it. */
export const NO_PASSWORD = "none";

export const hasPassword = (user: { password_hash: string }): boolean => user.password_hash !== NO_PASSWORD;

const INVALID = "Incorrect username or password";

/**
 * Checks a known user's password. After MAX_FAILED_LOGINS wrong ones in a
 * row the account is locked for LOCKOUT_MS, and even the right one is
 * refused (429). Throws `wrong` when the password doesn't match.
 */
export async function checkPassword(
  db: DB,
  user: Selectable<UsersTable>,
  password: string,
  wrong: HttpError,
): Promise<void> {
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
