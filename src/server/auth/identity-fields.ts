import { z } from "zod";

import { HttpError, isUniqueViolation } from "@/shared/errors";

import type { DB } from "../db";
import { acrossEvents } from "../db/event-scope";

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

export const USERNAME_TAKEN = "This username is taken. Choose another one.";

export const EMAIL_TAKEN = "There is already an account with this email. Sign in to that one instead.";

/** Whether another account than this one has an email. */
export async function emailTaken(db: DB, email: string, userId = 0): Promise<boolean> {
  return Boolean(
    await db.selectFrom("users").select("id").where("email", "=", email).where("id", "!=", userId).executeTakeFirst(),
  );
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
