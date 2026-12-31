/*
 * A member's private link to the wedding's calendar, for the calendar app on
 * their phone. It belongs to their membership, so it stops when they leave or
 * are taken out, and while their account is blocked or the wedding is
 * cancelled. One for each member: a new one stops the one before.
 *
 * Like a session, the database keeps only the token's SHA-256.
 */
import { createHash, randomBytes } from "node:crypto";

import type { Kysely } from "kysely";

import { runAs, signedInId } from "@/server/actor";
import type { DB } from "@/server/db";
import type { Database } from "@/server/db/types";
import { budgetOf } from "@/shared/domain/members";
import { refuse } from "@/shared/errors";
import type { Lang } from "@/shared/i18n";

import { calendarFeed } from "./calendar-feed";

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

async function membershipIn(db: Kysely<Database>, eventId: number): Promise<number> {
  const member = await db
    .selectFrom("event_members")
    .select("id")
    .where("event_id", "=", eventId)
    .where("user_id", "=", signedInId())
    .executeTakeFirst();
  if (!member) throw refuse(409, "notAMember");
  return member.id;
}

/** Whether the signed-in person has a link; the link itself can't be read again. */
export async function hasCalendarLink(db: DB, eventId: number): Promise<{ made: boolean }> {
  const member = await membershipIn(db, eventId);
  const link = await db.selectFrom("calendar_links").select("id").where("member_id", "=", member).executeTakeFirst();
  return { made: Boolean(link) };
}

/** Makes their link, whose token only this answer tells. */
export async function makeCalendarLink(db: DB, eventId: number): Promise<{ token: string }> {
  const token = randomBytes(32).toString("base64url");
  await db.transaction().execute(async (trx) => {
    const member = await membershipIn(trx, eventId);
    await trx.deleteFrom("calendar_links").where("member_id", "=", member).execute();
    await trx
      .insertInto("calendar_links")
      .values({ member_id: member, token_hash: hashToken(token) })
      .execute();
  });
  return { token };
}

export async function stopCalendarLink(db: DB, eventId: number): Promise<{ ok: true }> {
  const member = await membershipIn(db, eventId);
  await db.deleteFrom("calendar_links").where("member_id", "=", member).execute();
  return { ok: true };
}

/** The calendar behind a link, with the payments when its owner sees the budget; null when the link doesn't work (any more). */
export async function followedCalendar(db: DB, token: string, lang: Lang): Promise<string | null> {
  const owner = await db
    .selectFrom("calendar_links as link")
    .innerJoin("event_members as member", "member.id", "link.member_id")
    .innerJoin("events", "events.id", "member.event_id")
    .innerJoin("users", "users.id", "member.user_id")
    .select(["events.id", "events.name", "member.role", "member.budget"])
    .where("link.token_hash", "=", hashToken(token))
    .where("users.blocked_at", "is", null)
    .where("events.cancelled_at", "is", null)
    .executeTakeFirst();
  if (!owner) return null;
  const seesBudget = budgetOf(owner) === "see";
  return runAs({ userId: null, name: "Calendar link", eventId: owner.id, readOnly: true }, () =>
    calendarFeed(db, { wedding: owner, seesBudget, lang }),
  );
}
