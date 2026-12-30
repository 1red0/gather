import { createHash, randomBytes } from "node:crypto";

import type { Kysely } from "kysely";

import { currentActor, currentEventId } from "@/server/actor";
import { forgetExpired } from "@/server/auth/expired";
import type { SessionUser } from "@/server/auth/session";
import type { DB } from "@/server/db";
import type { Database } from "@/server/db/types";
import type { UserRole } from "@/shared/domain/enums";
import { INVITE_DAYS, type Invitation, type Invite, type NewInvite } from "@/shared/domain/invites";
import { type Access, budgetOf, receiptsOf } from "@/shared/domain/members";
import type { OpenedWedding } from "@/shared/domain/weddings";
import { refuse } from "@/shared/errors";

import { checkReceipts, requireAdmin } from "./members";
import { opened } from "./weddings";

/*
 * Links that let someone into a wedding: an admin makes one for a role and
 * sends it; whoever signs in (or up) through it first becomes a member. It
 * works once, for INVITE_DAYS, and only while the person who made it still
 * manages the wedding, so an admin who was removed leaves no way back in.
 * Once used it only tells the person who used it that they are in already.
 *
 * Like a session, the database keeps only the token's SHA-256.
 */

const INVITE_MS = INVITE_DAYS * 24 * 60 * 60 * 1000;

/** The last moment there is: a link that was used stays as long as the membership it made. */
const NEVER = 8.64e15;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** The invites that still work, of every wedding. */
const working = (db: Kysely<Database>) =>
  db
    .selectFrom("event_invites as invite")
    .innerJoin("events", "events.id", "invite.event_id")
    .leftJoin("event_members as inviter", (join) =>
      join.onRef("inviter.user_id", "=", "invite.created_by").onRef("inviter.event_id", "=", "invite.event_id"),
    )
    .leftJoin("users as sender", "sender.id", "inviter.user_id")
    .select(["invite.id", "invite.event_id", "events.name as wedding", "sender.username as from", "invite.expires_at"])
    .select(["invite.name", "invite.role", "invite.receipts", "invite.budget"])
    .where("invite.member_id", "is", null)
    .where("invite.expires_at", ">", Date.now())
    .where((eb) =>
      eb.or([
        eb.exists(
          eb
            .selectFrom("users")
            .select("users.id")
            .whereRef("users.id", "=", "invite.created_by")
            .where("users.master", "=", 1),
        ),
        eb.exists(
          eb
            .selectFrom("event_members as maker")
            .select("maker.id")
            .whereRef("maker.user_id", "=", "invite.created_by")
            .whereRef("maker.event_id", "=", "invite.event_id")
            .where("maker.role", "=", "admin"),
        ),
      ]),
    );

const toApi = (row: Access & Pick<Invite, "id" | "name"> & { expires_at: number | string }): Invite => ({
  id: row.id,
  name: row.name,
  role: row.role,
  receipts: receiptsOf(row),
  budget: budgetOf(row),
  expires_at: Number(row.expires_at),
});

/** The links of the open wedding that nobody used yet, newest first. */
export async function listInvites(db: DB): Promise<Invite[]> {
  requireAdmin();
  await forgetExpired(db);
  return (await working(db).where("invite.event_id", "=", currentEventId()).orderBy("invite.id", "desc").execute()).map(
    toApi,
  );
}

/** Makes a link, whose token only this answer tells. */
export async function createInvite(db: DB, access: Access & { name: string | null }): Promise<NewInvite> {
  requireAdmin();
  checkReceipts(access);
  const { userId } = currentActor();
  if (userId === null) throw refuse(401, "signInFirst");
  const token = randomBytes(32).toString("base64url");
  const now = Date.now();
  await forgetExpired(db);
  const row = await db
    .insertInto("event_invites")
    .values({
      event_id: currentEventId(),
      token_hash: hashToken(token),
      ...access,
      created_by: userId,
      created_at: now,
      expires_at: now + INVITE_MS,
    })
    .returning(["id", "name", "role", "receipts", "budget", "expires_at"])
    .executeTakeFirstOrThrow();
  return { invite: toApi(row), token };
}

/** Makes a link stop working. */
export async function cancelInvite(db: DB, id: number): Promise<{ ok: true }> {
  requireAdmin();
  const result = await db
    .deleteFrom("event_invites")
    .where("id", "=", id)
    .where("event_id", "=", currentEventId())
    .where("member_id", "is", null)
    .executeTakeFirst();
  if (!Number(result.numDeletedRows)) throw refuse(404, "invitationGone");
  return { ok: true };
}

const findInvite = (db: Kysely<Database>, token: string) =>
  working(db).where("invite.token_hash", "=", hashToken(token)).executeTakeFirst();

const isMember = async (db: Kysely<Database>, userId: number, eventId: number) =>
  Boolean(
    await db
      .selectFrom("event_members")
      .select("id")
      .where("user_id", "=", userId)
      .where("event_id", "=", eventId)
      .executeTakeFirst(),
  );

/** The wedding that someone joined through this link, if they are still in it. */
const joinedThrough = (db: Kysely<Database>, token: string, userId: number) =>
  db
    .selectFrom("event_invites as invite")
    .innerJoin("event_members as member", "member.id", "invite.member_id")
    .innerJoin("events", "events.id", "invite.event_id")
    .select(["events.name as wedding", "member.role", "invite.expires_at"])
    .where("invite.token_hash", "=", hashToken(token))
    .where("member.user_id", "=", userId)
    .executeTakeFirst();

const shown = ({ wedding, role, expires_at }: { wedding: string; role: UserRole; expires_at: number | string }) => ({
  wedding,
  role,
  expires_at: Number(expires_at),
});

/** What a link is for, or null when it doesn't work (any more). */
export async function getInvitation(db: DB, token: string, user: SessionUser | null): Promise<Invitation | null> {
  const used = user && (await joinedThrough(db, token, user.id));
  if (used) return { ...shown(used), from: null, username: user.username, joined: true, used: true };
  const invite = await findInvite(db, token);
  if (!invite) return null;
  const joined = user !== null && (Boolean(user.master) || (await isMember(db, user.id, invite.event_id)));
  return { ...shown(invite), from: invite.from, username: user?.username ?? null, joined, used: false };
}

/** Uses a link up: the signed-in person becomes a member and the wedding opens. Null when the link doesn't work (any more). */
export async function acceptInvite(db: DB, token: string): Promise<OpenedWedding | null> {
  const { userId, master } = currentActor();
  if (userId === null) throw refuse(401, "signInFirst");
  const eventId = await db.transaction().execute(async (trx) => {
    const invite = await findInvite(trx, token);
    if (!invite) return null;
    // Opening their own link to see what it looks like must not use it up.
    if (master || (await isMember(trx, userId, invite.event_id))) throw refuse(409, "weddingAlreadyOpen");
    const { id } = await trx
      .insertInto("event_members")
      .values({
        event_id: invite.event_id,
        user_id: userId,
        role: invite.role,
        receipts: invite.receipts,
        budget: invite.budget,
        created_at: Date.now(),
      })
      .returning("id")
      .executeTakeFirstOrThrow();
    // Of two people at once, only the first gets in: the other's membership is rolled back.
    const used = await trx
      .updateTable("event_invites")
      .set({ member_id: id, name: null, expires_at: NEVER })
      .where("id", "=", invite.id)
      .where("member_id", "is", null)
      .executeTakeFirst();
    if (!Number(used.numUpdatedRows)) throw refuse(404, "invitationNotValid");
    return invite.event_id;
  });
  return eventId === null ? null : opened(db, eventId);
}
