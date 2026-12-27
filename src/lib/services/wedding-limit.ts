import type { Kysely } from "kysely";

import { currentActor } from "@/lib/audit";
import type { Database } from "@/lib/db/types";
import { DEFAULT_WEDDINGS_PER_ACCOUNT, type OwnWeddingLimit, type UsualWeddingLimit } from "@/lib/domain/wedding-limit";
import { HttpError } from "@/lib/errors";

import { contactEmail } from "./storage";

/*
 * How many weddings an account may own, since each brings storage of its own.
 * The master account changes the usual number and gives an account another one
 * (services/accounts.ts); it has no limit itself. A lower limit takes nothing
 * away: whoever is above it only can't make or be handed another wedding.
 */

type Executor = Kysely<Database>;

async function usualLimit(db: Executor): Promise<number> {
  const chosen = await db.selectFrom("app_settings").select("value").where("name", "=", "weddings_per_account").executeTakeFirst();
  return chosen?.value ?? DEFAULT_WEDDINGS_PER_ACCOUNT;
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
  const { total } = await trx.selectFrom("events").select((eb) => eb.fn.countAll().as("total")).where("created_by", "=", userId).executeTakeFirstOrThrow();
  return Number(total) >= limit ? limit : null;
}

/** Refuses a new wedding to someone who owns as many as they may. */
export async function checkMayMake(trx: Executor, userId: number): Promise<void> {
  const limit = await limitReached(trx, userId);
  if (limit !== null) throw new HttpError(409, `Your account has reached its limit of weddings (${limit})`);
}

/** Refuses to hand a wedding to someone who owns as many as they may, or the limit could be passed that way. The master account decides for itself. */
export async function checkMayReceive(trx: Executor, userId: number): Promise<void> {
  if (currentActor().master) return;
  if ((await limitReached(trx, userId)) !== null) throw new HttpError(409, "They already own as many weddings as their account can have");
}

export async function getOwnLimit(db: Executor): Promise<OwnWeddingLimit> {
  const { userId, master } = currentActor();
  if (userId === null) throw new HttpError(401, "Authentication required");
  const contact_email = contactEmail();
  if (master) return { limit: null, contact_email };
  const { wedding_limit } = await db.selectFrom("users").select("wedding_limit").where("id", "=", userId).executeTakeFirstOrThrow();
  return { limit: wedding_limit ?? (await usualLimit(db)), contact_email };
}

function requireMaster(): void {
  if (!currentActor().master) throw new HttpError(403, "Only the master account can manage all accounts");
}

export async function getUsualLimit(db: Executor): Promise<UsualWeddingLimit> {
  requireMaster();
  return { limit: await usualLimit(db) };
}

export async function setUsualLimit(db: Executor, value: number): Promise<UsualWeddingLimit> {
  requireMaster();
  await db
    .insertInto("app_settings")
    .values({ name: "weddings_per_account", value })
    .onConflict((conflict) => conflict.column("name").doUpdateSet({ value }))
    .execute();
  return { limit: value };
}
