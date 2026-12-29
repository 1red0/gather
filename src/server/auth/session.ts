import { createHash, randomBytes } from "node:crypto";

import { cookies } from "next/headers";

import type { Actor } from "../actor";
import { getDb, type DB } from "../db";
import type { ReceiptAccess, UserRole } from "@/shared/domain/enums";
import { receiptsOf } from "@/shared/domain/members";
import { HttpError } from "@/shared/errors";

import { SECURE_COOKIES, SESSION_COOKIE } from "./cookie";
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

export const NO_EVENT_MESSAGE = "This account isn't part of any wedding";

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
  await db.deleteFrom("sessions").where("expires_at", "<", now).execute();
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

/** The user for a session token, or null if the session is unknown or expired, or the account is blocked. */
export async function getSessionUser(
  db: DB,
  token: string,
): Promise<(SessionUser & { expiresAt: number; renewed: boolean }) | null> {
  const row = await db
    .selectFrom("sessions")
    .innerJoin("users", "users.id", "sessions.user_id")
    .leftJoin("event_members", "event_members.user_id", "sessions.user_id")
    .leftJoin("events", "events.id", "event_members.event_id")
    // All of them: a preview whose database lacks the newest column of an account must still let people in.
    .selectAll("users")
    .select(["sessions.id as sessionId", "sessions.expires_at", "sessions.event_id as openId"])
    .select([
      "event_members.event_id",
      "events.name as eventName",
      "event_members.role as eventRole",
      "event_members.receipts as eventReceipts",
    ])
    .where("sessions.id", "=", hashToken(token))
    // The wedding this session has open or, when there is none (any more), the first one they joined.
    .orderBy((eb) => eb.case().when("event_members.event_id", "=", eb.ref("sessions.event_id")).then(0).else(1).end())
    .orderBy("event_members.id")
    .limit(1)
    .executeTakeFirst();
  // Blocking ends the sessions there are; one that was just starting then opens nothing either.
  if (!row || row.blocked_at != null) return null;

  const now = Date.now();
  let expiresAt = Number(row.expires_at);
  let renewed = false;
  if (expiresAt <= now) {
    await db.deleteFrom("sessions").where("id", "=", row.sessionId).execute();
    return null;
  }
  if (expiresAt - now < SESSION_TTL_MS / 2) {
    expiresAt = now + SESSION_TTL_MS;
    renewed = true;
    await db.updateTable("sessions").set({ expires_at: expiresAt }).where("id", "=", row.sessionId).execute();
  }
  const { event_id: id, eventName: name, eventRole: role } = row;
  if (row.master)
    return {
      id: row.id,
      username: row.username,
      email: row.email ?? null,
      event: await masterEvent(db, row.openId ?? id, id),
      master: true,
      ...mustChange(row),
      expiresAt,
      renewed,
    };
  const event =
    id === null || name === null || role === null
      ? null
      : { id, name, role, receipts: receiptsOf({ role, receipts: row.eventReceipts ?? "none" }) };
  return {
    id: row.id,
    username: row.username,
    email: row.email ?? null,
    event,
    ...mustChange(row),
    expiresAt,
    renewed,
  };
}

/** The wedding the master account has open: any there is, as its admin. `memberOf` is that wedding too when it is a member. */
async function masterEvent(db: DB, eventId: number | null, memberOf: number | null): Promise<OpenEvent | null> {
  if (eventId === null) return null;
  const event = await db.selectFrom("events").select(["id", "name"]).where("id", "=", eventId).executeTakeFirst();
  return event
    ? { ...event, role: "admin", receipts: "manage", ...(eventId !== memberOf && { visiting: true }) }
    : null;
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

/** The signed-in user; throws 401 when there is no valid session. */
export async function requireUser(): Promise<SessionUser> {
  const token = await readSessionToken();
  const user = token ? await getSessionUser(await getDb(), token) : null;
  if (!user) throw new HttpError(401, "Authentication required");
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
  if (!event) throw new HttpError(403, NO_EVENT_MESSAGE);
  return {
    userId: id,
    name: event.visiting ? MASTER_LABEL : username,
    readOnly: event.role === "viewer",
    admin: event.role === "admin",
    receipts: event.receipts,
    eventId: event.id,
    ...(master && { master }),
  };
}
