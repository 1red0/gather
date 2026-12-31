import { createHash, randomBytes } from "node:crypto";

import { cookies, headers } from "next/headers";

import type { Actor } from "../actor";
import { getDb, type DB } from "../db";
import type { BudgetAccess, ReceiptAccess, UserRole } from "@/shared/domain/enums";
import { budgetOf, receiptsOf } from "@/shared/domain/members";
import { WEDDING_HEADER } from "@/shared/domain/weddings";
import { refuse } from "@/shared/errors";

import { SECURE_COOKIES, SESSION_COOKIE } from "./cookie";
import { forgetExpired } from "./expired";
import { claimMaster } from "./master";
import { mustChange, type PublicUser } from "./temporary-password";

/*
 * Sessions: the browser holds a random 256-bit token in an HttpOnly cookie;
 * the database stores only its SHA-256, so a leaked database can't be used
 * to sign in. Sessions last 30 days and are extended when used in their
 * second half.
 */

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const SECURE = SECURE_COOKIES;
export { SESSION_COOKIE };

/** Who the history names for what the master account does in a wedding it isn't a member of. */
const MASTER_LABEL = "Master account";

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

function cookieOptions(expiresAt: number) {
  return {
    httpOnly: true,
    secure: SECURE,
    sameSite: "lax" as const,
    path: "/",
    expires: new Date(expiresAt),
  };
}

/** Starts a session, with this wedding open (without one, the wedding they joined first). On a server with no master account, it becomes theirs. */
export async function createSession(
  db: DB,
  userId: number,
  eventId: number | null = null,
): Promise<{ token: string; expiresAt: number }> {
  const token = randomBytes(32).toString("base64url");
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  await forgetExpired(db);
  await db
    .insertInto("sessions")
    .values({ id: hashToken(token), user_id: userId, created_at: now, expires_at: expiresAt, event_id: eventId })
    .execute();
  await claimMaster(db, userId);
  return { token, expiresAt };
}

/** The wedding a session has open, and what its user may do in it. */
export interface OpenEvent {
  id: number;
  name: string;
  role: UserRole;
  receipts: ReceiptAccess;
  budget: BudgetAccess;
  /** Its plan can only be read since then; null while it takes place. */
  cancelled_at: number | null;
  /** The master account in a wedding it isn't a member of: its members don't get to see who that is. */
  visiting?: true;
}

/** A signed-in user; `event` is null while they are in no wedding. */
export interface SessionUser extends PublicUser {
  event: OpenEvent | null;
  /** Null until they add one. */
  email: string | null;
  /** The master account: admin of every wedding, part of it or not. */
  master?: true;
}

/** A session with its account, and the wedding `asked` for. Without one of theirs there, it is the one the session has open or, when there is none (any more), the first one they joined. */
const findSession = (db: DB, token: string, asked: number | null) =>
  db
    .selectFrom("sessions")
    .innerJoin("users", "users.id", "sessions.user_id")
    .leftJoin("event_members", "event_members.user_id", "sessions.user_id")
    .leftJoin("events", "events.id", "event_members.event_id")
    // All of them: a preview whose database lacks the newest column of one must still let people in.
    // The account's come second, so they win where both have one, such as `id`.
    .selectAll("events")
    .selectAll("event_members")
    .selectAll("users")
    .select(["sessions.id as sessionId", "sessions.expires_at", "sessions.event_id as openId"])
    .select([
      "event_members.event_id",
      "events.name as eventName",
      "event_members.role as eventRole",
      "event_members.receipts as eventReceipts",
    ])
    .where("sessions.id", "=", hashToken(token))
    .orderBy((eb) =>
      eb
        .case()
        .when("event_members.event_id", "=", asked ?? 0)
        .then(0)
        .when("event_members.event_id", "=", eb.ref("sessions.event_id"))
        .then(1)
        .else(2)
        .end(),
    )
    .orderBy("event_members.id")
    .limit(1)
    .executeTakeFirst();

type FoundSession = NonNullable<Awaited<ReturnType<typeof findSession>>>;

/** Until when the session lasts now: longer once it is in its second half. Null when it is over, which deletes it. */
async function keepAlive(
  db: DB,
  { sessionId, expires_at }: FoundSession,
): Promise<{ expiresAt: number; renewed: boolean } | null> {
  const now = Date.now();
  const expiresAt = Number(expires_at);
  if (expiresAt <= now) {
    await db.deleteFrom("sessions").where("id", "=", sessionId).execute();
    return null;
  }
  if (expiresAt - now >= SESSION_TTL_MS / 2) return { expiresAt, renewed: false };
  const later = now + SESSION_TTL_MS;
  await db.updateTable("sessions").set({ expires_at: later }).where("id", "=", sessionId).execute();
  return { expiresAt: later, renewed: true };
}

/** Null as well where the column is missing: a preview's database may be older. */
const moment = (millis: number | string | null | undefined) => (millis == null ? null : Number(millis));

/** The wedding a member has open, and what they may do in it. */
function memberEvent({
  event_id: id,
  eventName: name,
  eventRole: role,
  eventReceipts,
  budget,
  cancelled_at,
}: FoundSession): OpenEvent | null {
  if (id === null || name === null || role === null) return null;
  return {
    id,
    name,
    role,
    receipts: receiptsOf({ role, receipts: eventReceipts ?? "none" }),
    budget: budgetOf({ role, budget: budget ?? "none" }),
    cancelled_at: moment(cancelled_at),
  };
}

/** The user for a session token, in the wedding `asked` for when they may open it; null if the session is unknown or expired, or the account is blocked. */
export async function getSessionUser(
  db: DB,
  token: string,
  asked: number | null = null,
): Promise<(SessionUser & { expiresAt: number; renewed: boolean }) | null> {
  const row = await findSession(db, token, asked);
  // Blocking ends the sessions there are; one that was just starting then opens nothing either.
  if (!row || row.blocked_at != null) return null;
  const lasting = await keepAlive(db, row);
  if (!lasting) return null;
  const event = row.master ? await masterEvent(db, [asked, row.openId, row.event_id], row.event_id) : memberEvent(row);
  return {
    id: row.id,
    username: row.username,
    email: row.email ?? null,
    event,
    ...(row.master && { master: true }),
    ...mustChange(row),
    ...lasting,
  };
}

/** The wedding the master account has open, as its admin: the first of these that is still there. `memberOf` is that wedding too when it is a member. */
async function masterEvent(db: DB, wanted: Array<number | null>, memberOf: number | null): Promise<OpenEvent | null> {
  const ids = wanted.filter((id) => id !== null);
  if (!ids.length) return null;
  const events = await db.selectFrom("events").selectAll().where("id", "in", ids).execute();
  const event = ids.map((id) => events.find((found) => found.id === id)).find(Boolean);
  if (!event) return null;
  const { id, name, cancelled_at } = event;
  return {
    id,
    name,
    role: "admin",
    receipts: "manage",
    budget: "see",
    cancelled_at: moment(cancelled_at),
    ...(id !== memberOf && { visiting: true }),
  };
}

/** Opens a wedding in the current session. The caller checks that the user may open it. */
export async function openInSession(db: DB, eventId: number): Promise<void> {
  const token = await readSessionToken();
  if (token) await db.updateTable("sessions").set({ event_id: eventId }).where("id", "=", hashToken(token)).execute();
}

export async function deleteSession(db: DB, token: string): Promise<void> {
  await db.deleteFrom("sessions").where("id", "=", hashToken(token)).execute();
}

// ---------------------------------------------------------------------------
// Cookie helpers for route handlers
// ---------------------------------------------------------------------------

export async function setSessionCookie(token: string, expiresAt: number): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, token, cookieOptions(expiresAt));
}

export async function clearSessionCookie(): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, "", { ...cookieOptions(0), maxAge: 0 });
}

export async function readSessionToken(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value || undefined;
}

/** The wedding the request names (see WEDDING_HEADER), or `named` in its address; null when it names none, and 0, which is none, for what can't be an id. */
export async function askedWedding(named: string | null = null): Promise<number | null> {
  const asked = (await headers()).get(WEDDING_HEADER) ?? named;
  if (asked === null) return null;
  return /^\d{1,9}$/.test(asked) ? Number(asked) : 0;
}

/** The signed-in user, in the wedding `asked` for when they may open it; throws 401 when there is no valid session. */
export async function requireUser(asked: number | null = null): Promise<SessionUser> {
  const token = await readSessionToken();
  const user = token ? await getSessionUser(await getDb(), token, asked) : null;
  if (!user) throw refuse(401, "signInFirst");
  if (token && user.renewed) await setSessionCookie(token, user.expiresAt);
  const { id, username, email, event, master } = user;
  return {
    id,
    username,
    email,
    event,
    ...(master && { master }),
    ...(user.must_change_password && { must_change_password: true }),
  };
}

/** Who the database and the history see for a signed-in user (see runAs()), in the wedding they have open. Throws 403 when there is none. */
export function actorFor({ id, username, event, master }: SessionUser): Actor {
  if (!event) throw refuse(403, "noWedding");
  return {
    userId: id,
    name: event.visiting ? MASTER_LABEL : username,
    readOnly: event.role === "viewer",
    cancelled: event.cancelled_at !== null,
    admin: event.role === "admin",
    receipts: event.receipts,
    budget: event.budget,
    eventId: event.id,
    ...(master && { master }),
  };
}
