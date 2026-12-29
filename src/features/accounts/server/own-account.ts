import type { Kysely } from "kysely";

import { currentActor } from "@/server/actor";
import { signInMethods } from "@/server/auth/identities";
import { confirmPassword } from "@/server/auth/check-password";
import type { DB } from "@/server/db";
import type { Database } from "@/server/db/types";
import type { OwnAccount } from "@/shared/domain/own-account";
import { HttpError } from "@/shared/errors";

import { eraseWeddings, hasOtherAdmin } from "@/features/weddings/server/weddings";

/*
 * Deleting one's own account, for good. Weddings that are the person's go with
 * it or stay with their other admins, as the person chooses; those with nobody
 * else to manage them always go, so no guest's data is left without anyone to
 * ask. They simply leave everyone else's.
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
      can_stay: await hasOtherAdmin(db, id, userId),
    })),
  );
  return weddings
    .filter(({ owned, can_stay }) => owned || !can_stay)
    .map(({ id, name, can_stay }) => ({ id, name, can_stay }));
}

/** `confirmed`: whether they have just shown Google it's them. */
export async function getOwnAccount(db: DB, confirmed: boolean): Promise<OwnAccount> {
  const { userId, master = false } = currentActor();
  const { has_password } = await signInMethods(db, userId!);
  return { master, has_password, confirmed, weddings: await weddingsToSettle(db, userId!) };
}

/** Deletes the signed-in person's account and the weddings with the ids in `deleteWeddings`. Asks for the password, as whoever finds a browser signed in must not be able to. */
export async function deleteOwnAccount(
  db: DB,
  {
    password,
    confirmed,
    deleteWeddings,
  }: { password: string | undefined; confirmed: boolean; deleteWeddings: number[] },
): Promise<void> {
  const userId = currentActor().userId!;
  if ((await signInMethods(db, userId)).has_password) await confirmPassword(db, userId, password ?? "");
  else if (!confirmed) throw new HttpError(409, "Confirm with Google that it's you first");

  await db.transaction().execute(async (trx) => {
    const weddings = await weddingsToSettle(trx, userId);
    const chosen = new Set(deleteWeddings);
    // What they agreed to is what happens, also when someone joined or left a wedding meanwhile.
    const agreed = weddings.filter(({ id }) => chosen.has(id));
    if (agreed.length !== chosen.size || weddings.some(({ id, can_stay }) => !can_stay && !chosen.has(id))) {
      throw new HttpError(409, "Your weddings have changed meanwhile. Close this and try again.");
    }
    // Not by currentActor(): it may have become the master account since. Without one, the next person to sign in would be.
    const gone = await trx.deleteFrom("users").where("id", "=", userId).where("master", "=", 0).executeTakeFirst();
    if (!Number(gone.numDeletedRows)) throw new HttpError(409, "The master account can't be deleted");
    await eraseWeddings(trx, [...chosen]);
  });
}
