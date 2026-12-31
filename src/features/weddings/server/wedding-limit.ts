import type { Kysely } from "kysely";

import { currentActor } from "@/server/actor";
import type { Database } from "@/server/db/types";
import {
  DEFAULT_WEDDINGS_PER_ACCOUNT,
  type OwnWeddingLimit,
  type UsualWeddingLimit,
} from "@/shared/domain/wedding-limit";

import { readSetting, saveSetting } from "@/server/app-settings";
import { readContact } from "@/server/contact";
import { refuse } from "@/shared/errors";

/*
 * How many weddings an account may own, since each brings storage of its own.
 * The master account changes the usual number and gives an account another one
 * (features/accounts/server/accounts.ts); it has no limit itself. A lower limit takes nothing
 * away: whoever is above it only can't make or be handed another wedding.
 */

type Executor = Kysely<Database>;

async function usualLimit(db: Executor): Promise<number> {
  return (await readSetting(db, "weddings_per_account")) ?? DEFAULT_WEDDINGS_PER_ACCOUNT;
}

/** The limit an account is at; null while it may own another wedding. Run it in the transaction that gives it one. */
async function limitReached(trx: Executor, userId: number): Promise<number | null> {
  // Changes nothing, but holds the row: of two requests at once, the second waits and counts the first one's wedding.
  const account = await trx
    .updateTable("users")
    .set((eb) => ({ wedding_limit: eb.ref("wedding_limit") }))
    .where("id", "=", userId)
    .returning(["wedding_limit", "master"])
    .executeTakeFirstOrThrow();
  if (account.master) return null;
  const limit = account.wedding_limit ?? (await usualLimit(trx));
  const { total } = await trx
    .selectFrom("events")
    .select((eb) => eb.fn.countAll().as("total"))
    .where("created_by", "=", userId)
    .executeTakeFirstOrThrow();
  return Number(total) >= limit ? limit : null;
}

/** Refuses a new wedding to someone who owns as many as they may. */
export async function checkMayMake(trx: Executor, userId: number): Promise<void> {
  const limit = await limitReached(trx, userId);
  if (limit !== null) throw refuse(409, "weddingLimit", { limit });
}

/** Whether someone may own one wedding more; the master account decides for itself. */
export const mayReceive = async (trx: Executor, userId: number): Promise<boolean> =>
  currentActor().master === true || (await limitReached(trx, userId)) === null;

/** Refuses to hand a wedding to someone who owns as many as they may, or the limit could be passed that way. The master account decides for itself. */
export async function checkMayReceive(trx: Executor, userId: number): Promise<void> {
  if (!(await mayReceive(trx, userId))) throw refuse(409, "theirWeddingLimit");
}

export async function getOwnLimit(db: Executor): Promise<OwnWeddingLimit> {
  const { userId, master } = currentActor();
  if (userId === null) throw refuse(401, "signInFirst");
  const { email: contact_email } = await readContact(db);
  if (master) return { limit: null, contact_email };
  const { wedding_limit } = await db
    .selectFrom("users")
    .select("wedding_limit")
    .where("id", "=", userId)
    .executeTakeFirstOrThrow();
  return { limit: wedding_limit ?? (await usualLimit(db)), contact_email };
}

function requireMaster(): void {
  if (!currentActor().master) throw refuse(403, "masterOnlyAccounts");
}

export async function getUsualLimit(db: Executor): Promise<UsualWeddingLimit> {
  requireMaster();
  return { limit: await usualLimit(db) };
}

export async function setUsualLimit(db: Executor, value: number): Promise<UsualWeddingLimit> {
  requireMaster();
  await saveSetting(db, "weddings_per_account", value);
  return { limit: value };
}
