import { HttpError } from "@/shared/errors";

import type { DB } from "../db";
import { reportError } from "../monitoring";
import { usernameSchema } from "./identity-fields";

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
