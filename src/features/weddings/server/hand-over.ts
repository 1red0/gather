import type { Kysely } from "kysely";

import { currentActor, signedInId } from "@/server/actor";
import { dropOffers, giveWedding } from "@/server/auth/memberships";
import type { DB } from "@/server/db";
import type { Database } from "@/server/db/types";
import type { NextOwner, Wedding } from "@/shared/domain/weddings";
import { refuse } from "@/shared/errors";

import { checkMayMake, checkMayReceive, mayReceive } from "./wedding-limit";
import { findWedding } from "./weddings";

/*
 * Giving a wedding to another of its members, for good: only the new owner can
 * give it back. So its name has to be typed, as for deleting it, and the other
 * one has to take it. The owner before stays an admin and can leave.
 *
 * Whoever may delete a wedding may hand it over: its owner, the master account
 * or, when the owner's account is gone, any admin. The master account doesn't
 * wait for an answer, as it does this for people who can't, and may go past
 * the limit of the one it goes to (wedding-limit.ts).
 */

type Executor = Kysely<Database>;

/** The wedding, for someone who may hand it over. */
async function findOwn(db: Executor, id: number): Promise<Wedding> {
  const wedding = await findWedding(db, id);
  if (!wedding.can_delete) throw refuse(403, "ownerOnlyHandOver");
  return wedding;
}

/** The others in a wedding who could own it: not who is blocked, nor who still has a password that somebody else made. */
const nextOwners = (db: Executor, eventId: number) =>
  db
    .selectFrom("event_members")
    .innerJoin("users", "users.id", "event_members.user_id")
    .innerJoin("events", "events.id", "event_members.event_id")
    .select(["users.id", "users.username", "event_members.role"])
    .where("event_members.event_id", "=", eventId)
    .where("users.blocked_at", "is", null)
    .where("users.temp_password_expires_at", "is", null)
    .where((eb) => eb.or([eb("events.created_by", "is", null), eb("events.created_by", "!=", eb.ref("users.id"))]))
    .orderBy("users.username");

export async function listNextOwners(db: Executor, eventId: number): Promise<NextOwner[]> {
  await findOwn(db, eventId);
  const { userId } = currentActor();
  return (await nextOwners(db, eventId).execute()).filter(({ id }) => id !== userId);
}

/** Offers a wedding to one of listNextOwners(), in place of any offer before; from the master account it is theirs at once. */
export async function offerWedding(
  db: DB,
  eventId: number,
  { user_id, name }: { user_id: number; name: string },
): Promise<Wedding> {
  return db.transaction().execute(async (trx) => {
    const wedding = await findOwn(trx, eventId);
    if (user_id === currentActor().userId) throw refuse(409, "handOverToOther");
    if (!(await nextOwners(trx, eventId).where("users.id", "=", user_id).executeTakeFirst()))
      throw refuse(409, "cannotOwn");
    if (name !== wedding.name) throw refuse(422, "wrongWeddingName");
    await checkMayReceive(trx, user_id);
    if (currentActor().master) await giveWedding(trx, eventId, user_id);
    else {
      await dropOffers(trx, eventId);
      await trx
        .updateTable("event_members")
        .set({ offered_at: Date.now() })
        .where("event_id", "=", eventId)
        .where("user_id", "=", user_id)
        .execute();
    }
    return findWedding(trx, eventId);
  });
}

/**
 * Leaves the wedding of an account that is being deleted to another member. They
 * manage it from now on, and own it too unless they own as many as they may: it
 * then has no owner, and its admins look after it.
 */
export async function leaveWeddingTo(trx: Executor, eventId: number, userId: number): Promise<void> {
  if (await mayReceive(trx, userId)) return giveWedding(trx, eventId, userId);
  await trx
    .updateTable("event_members")
    .set({ role: "admin" })
    .where("event_id", "=", eventId)
    .where("user_id", "=", userId)
    .execute();
}

/** Takes the wedding that was offered to the signed-in person. */
export async function takeOffered(db: DB, eventId: number): Promise<Wedding> {
  return db.transaction().execute(async (trx) => {
    if (!(await findWedding(trx, eventId)).offered_to_me) throw refuse(409, "offerGone");
    await checkMayMake(trx, signedInId());
    await giveWedding(trx, eventId, signedInId());
    return findWedding(trx, eventId);
  });
}

/** Takes an offer back, or turns it down: for who may hand the wedding over, and for who it was offered to. */
export async function endOffer(db: DB, eventId: number): Promise<Wedding> {
  const wedding = await findWedding(db, eventId);
  if (!wedding.offered_to_me && !wedding.can_delete) throw refuse(403, "ownerOnlyHandOver");
  await dropOffers(db, eventId);
  return findWedding(db, eventId);
}
