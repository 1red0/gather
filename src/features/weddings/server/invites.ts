import { createHash, randomBytes } from "node:crypto";

import type { Kysely } from "kysely";

import { currentActor, currentEventId } from "@/server/actor";
import type { SessionUser } from "@/server/auth/session";
import type { DB } from "@/server/db";
import type { Database } from "@/server/db/types";
import type { ReceiptAccess, UserRole } from "@/shared/domain/enums";
import { INVITE_DAYS, type Invitation, type Invite, type NewInvite } from "@/shared/domain/invites";
import { receiptsOf, type Member } from "@/shared/domain/members";
import type { OpenedWedding } from "@/shared/domain/weddings";
import { HttpError } from "@/shared/errors";

import { checkReceipts, requireAdmin } from "./members";
import { opened } from "./weddings";

/*
 * Links that let someone into a wedding: an admin makes one for a role and
 * sends it; whoever signs in (or up) through it first becomes a member. It
 * works once, for INVITE_DAYS, and only while the person who made it still
 * manages the wedding, so an admin who was removed leaves no way back in.
 *
 * Like a session, the database keeps only the token's SHA-256.
 */

const INVITE_MS = INVITE_DAYS * 24 * 60 * 60 * 1000;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** The invites that still work, of every wedding. */
const working = (db: Kysely<Database>) =>
  db
    .selectFrom("event_invites as invite")
    .innerJoin("events", "events.id", "invite.event_id")
    .select(["invite.id", "invite.event_id", "events.name", "invite.role", "invite.receipts", "invite.expires_at"])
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

const toApi = (row: { id: number; role: UserRole; receipts: ReceiptAccess; expires_at: number | string }): Invite => ({
  id: row.id,
  role: row.role,
  receipts: receiptsOf(row),
  expires_at: Number(row.expires_at),
});

/** The links of the open wedding that nobody used yet, newest first. */
export async function listInvites(db: DB): Promise<Invite[]> {
  requireAdmin();
  return (await working(db).where("invite.event_id", "=", currentEventId()).orderBy("invite.id", "desc").execute()).map(
    toApi,
  );
}

/** Makes a link, whose token only this answer tells. */
export async function createInvite(db: DB, access: Pick<Member, "role" | "receipts">): Promise<NewInvite> {
  requireAdmin();
  checkReceipts(access);
  const { userId } = currentActor();
  if (userId === null) throw new HttpError(401, "Authentication required");
  const token = randomBytes(32).toString("base64url");
  const now = Date.now();
  await db.deleteFrom("event_invites").where("expires_at", "<=", now).execute();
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
    .returning(["id", "role", "receipts", "expires_at"])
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
    .executeTakeFirst();
  if (!Number(result.numDeletedRows)) throw new HttpError(404, "This invitation was already used or cancelled");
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

/** What a link is for, or null when it doesn't work (any more). */
export async function getInvitation(db: DB, token: string, user: SessionUser | null): Promise<Invitation | null> {
  const invite = await findInvite(db, token);
  if (!invite) return null;
  return {
    wedding: invite.name,
    role: invite.role,
    expires_at: Number(invite.expires_at),
    username: user?.username ?? null,
    joined: user !== null && (Boolean(user.master) || (await isMember(db, user.id, invite.event_id))),
  };
}

/** Uses a link up: the signed-in person becomes a member and the wedding opens. Null when the link doesn't work (any more). */
export async function acceptInvite(db: DB, token: string): Promise<OpenedWedding | null> {
  const { userId, master } = currentActor();
  if (userId === null) throw new HttpError(401, "Authentication required");
  const eventId = await db.transaction().execute(async (trx) => {
    const invite = await findInvite(trx, token);
    if (!invite) return null;
    // Opening their own link to see what it looks like must not use it up.
    if (master || (await isMember(trx, userId, invite.event_id)))
      throw new HttpError(409, "You can already open this wedding");
    // Of two people at once, only the one who deletes it gets in.
    const used = await trx.deleteFrom("event_invites").where("id", "=", invite.id).executeTakeFirst();
    if (!Number(used.numDeletedRows)) return null;
    await trx
      .insertInto("event_members")
      .values({
        event_id: invite.event_id,
        user_id: userId,
        role: invite.role,
        receipts: invite.receipts,
        created_at: Date.now(),
      })
      .execute();
    return invite.event_id;
  });
  return eventId === null ? null : opened(db, eventId);
}
