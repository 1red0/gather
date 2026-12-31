import type { Kysely } from "kysely";

import { currentActor, signedInId } from "@/server/actor";
import { signInMethods } from "@/server/auth/identities";
import { confirmPassword } from "@/server/auth/check-password";
import type { DB } from "@/server/db";
import type { Database } from "@/server/db/types";
import { USER_ROLES } from "@/shared/domain/enums";
import type { OtherMember, OwnAccount, SettledWeddings } from "@/shared/domain/own-account";

import { leaveWeddingTo } from "@/features/weddings/server/hand-over";
import { eraseWeddings } from "@/features/weddings/server/weddings";
import { refuse } from "@/shared/errors";

/*
 * Deleting one's own account, for good. Weddings that are the person's go with
 * it, or are left to another member, as the person chooses; those with nobody
 * else in them always go, so no guest's data is left without anyone to ask. They
 * simply leave everyone else's.
 */

/** The person's weddings: the ones they own, and one without an owner that only they manage. */
async function weddingsToSettle(db: Kysely<Database>, userId: number): Promise<OwnAccount["weddings"]> {
  const rows = await db
    .selectFrom("events")
    .leftJoin("event_members", (join) =>
      join.onRef("event_members.event_id", "=", "events.id").on("event_members.user_id", "=", userId),
    )
    .select(["events.id", "events.name", "events.created_by"])
    .where((eb) =>
      eb.or([
        eb("events.created_by", "=", userId),
        eb.and([eb("events.created_by", "is", null), eb("event_members.role", "=", "admin")]),
      ]),
    )
    .orderBy("events.id")
    .execute();
  const weddings = await Promise.all(
    rows.map(async ({ id, name, created_by }) => ({
      id,
      name,
      owned: created_by === userId,
      members: await otherMembers(db, id, userId),
    })),
  );
  return weddings
    .filter(({ owned, members }) => owned || !members.some(({ role, can_take }) => can_take && role === "admin"))
    .map(({ id, name, members }) => ({ id, name, members }));
}

/** Who else is in a wedding, the ones to leave it to first: its admins, then who may change it. */
async function otherMembers(db: Kysely<Database>, eventId: number, userId: number): Promise<OtherMember[]> {
  const rows = await db
    .selectFrom("event_members")
    .innerJoin("users", "users.id", "event_members.user_id")
    .select(["users.id", "users.username", "users.blocked_at", "event_members.role"])
    .where("event_members.event_id", "=", eventId)
    .where("users.id", "!=", userId)
    .orderBy("users.username")
    .execute();
  return rows
    .map(({ blocked_at, ...member }) => ({ ...member, can_take: blocked_at === null }))
    .sort((one, other) => USER_ROLES.indexOf(one.role) - USER_ROLES.indexOf(other.role));
}

/** Refuses choices that don't fit the weddings as they are now, as when someone joined or left one meanwhile. */
function checkSettled(weddings: OwnAccount["weddings"], { leave_weddings, delete_weddings }: SettledWeddings): void {
  const chosen = [...leave_weddings, ...delete_weddings].map(({ id }) => id);
  const byId = new Map(weddings.map((wedding) => [wedding.id, wedding]));
  const isEach = chosen.length === weddings.length && new Set(chosen).size === chosen.length;
  const canTake = ({ id, user_id }: SettledWeddings["leave_weddings"][number]) =>
    byId.get(id)?.members.some((member) => member.id === user_id && member.can_take);
  if (!isEach || !chosen.every((id) => byId.has(id)) || !leave_weddings.every(canTake))
    throw refuse(409, "weddingsChanged");
  // Others lose their plan with it: as for deleting it on its own, the name has to be typed.
  const isNamed = ({ id, name }: SettledWeddings["delete_weddings"][number]) => {
    const wedding = byId.get(id);
    return !wedding?.members.length || name === wedding.name;
  };
  if (!delete_weddings.every(isNamed)) throw refuse(422, "wrongWeddingName");
}

/** `confirmed`: whether they have just shown Google it's them. */
export async function getOwnAccount(db: DB, confirmed: boolean): Promise<OwnAccount> {
  const { master = false } = currentActor();
  const userId = signedInId();
  const { has_password } = await signInMethods(db, userId);
  return { master, has_password, confirmed, weddings: await weddingsToSettle(db, userId) };
}

/** Deletes the signed-in person's account, with what they chose for each of their weddings. Asks for the password, as whoever finds a browser signed in must not be able to. */
export async function deleteOwnAccount(
  db: DB,
  { password, confirmed, ...settled }: SettledWeddings & { password: string | undefined; confirmed: boolean },
): Promise<void> {
  const userId = signedInId();
  if ((await signInMethods(db, userId)).has_password) await confirmPassword(db, userId, password ?? "");
  else if (!confirmed) throw refuse(409, "confirmWithGoogle");

  await db.transaction().execute(async (trx) => {
    checkSettled(await weddingsToSettle(trx, userId), settled);
    for (const { id, user_id } of settled.leave_weddings) await leaveWeddingTo(trx, id, user_id);
    // Not by currentActor(): it may have become the master account since. Without one, the next person to sign in would be.
    const gone = await trx.deleteFrom("users").where("id", "=", userId).where("master", "=", 0).executeTakeFirst();
    if (!Number(gone.numDeletedRows)) throw refuse(409, "masterNotDeleted");
    await eraseWeddings(
      trx,
      settled.delete_weddings.map(({ id }) => id),
    );
  });
}
