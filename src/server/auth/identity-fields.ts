import { z } from "zod";

import { REFUSALS } from "@/shared/domain/refusals";
import { isUniqueViolation, refuse } from "@/shared/errors";

import type { DB } from "../db";
import { acrossEvents } from "../db/event-scope";

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{3,64}$/, REFUSALS.usernameNotValid);

/** Kept in lower case, so one address can't have two accounts. */
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, REFUSALS.emailTooLong)
  .pipe(z.email(REFUSALS.emailNotValid));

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
    if (isUniqueViolation(error)) throw refuse(409, "usernameTaken");
    throw error;
  }
}
