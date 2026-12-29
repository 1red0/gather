import { HttpError } from "@/shared/errors";

import type { DB } from "../db";
import { checkPassword, hasPassword, WRONG_CURRENT_PASSWORD } from "./check-password";
import { usernameSchema } from "./identity-fields";
import { hashPassword, verifyPassword } from "./password";
import { passwordSchema } from "./schemas";
import { createSession } from "./session";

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
  { expiresAt = null, keepGoogle = false }: { expiresAt?: number | null; keepGoogle?: boolean } = {},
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
  { current, next, confirmed }: { current?: string; next: string; confirmed: boolean },
  eventId: number | null,
): Promise<{ token: string; expiresAt: number }> {
  passwordSchema.parse(next);
  const user = await db.selectFrom("users").selectAll().where("id", "=", userId).executeTakeFirst();
  if (!user) throw new HttpError(401, "Authentication required");
  // Not a 401: the session is fine, and a 401 would send the browser to the login page.
  if (!hasPassword(user)) {
    if (!confirmed) throw new HttpError(409, "Confirm with Google that it's you, then choose a password");
  } else if (user.temp_password_expires_at == null || current !== undefined) {
    await checkPassword(db, user, current ?? "", new HttpError(422, WRONG_CURRENT_PASSWORD));
  }
  if (await verifyPassword(next, user.password_hash)) {
    throw new HttpError(422, "The new password must be different from the current one");
  }
  await setPassword(db, user.username, next, { keepGoogle: true });
  return createSession(db, user.id, eventId);
}
