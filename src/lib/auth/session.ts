import { createHash, randomBytes } from "node:crypto";

import { cookies } from "next/headers";

import { getDb, type DB } from "@/lib/db";
import { HttpError } from "@/lib/errors";

import { SECURE_COOKIES, SESSION_COOKIE } from "./cookie";
import { mustChange, type PublicUser } from "./users";

/*
 * Sessions: the browser holds a random 256-bit token in an HttpOnly cookie;
 * the database stores only its SHA-256, so a leaked database can't be used
 * to sign in. Sessions last 30 days and are extended when used in their
 * second half.
 */

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const SECURE = SECURE_COOKIES;
export { SESSION_COOKIE };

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

export async function createSession(db: DB, userId: number): Promise<{ token: string; expiresAt: number }> {
  const token = randomBytes(32).toString("base64url");
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  await db.deleteFrom("sessions").where("expires_at", "<", now).execute();
  await db.insertInto("sessions").values({ id: hashToken(token), user_id: userId, created_at: now, expires_at: expiresAt }).execute();
  return { token, expiresAt };
}

/** The user for a session token, or null if the session is unknown or expired. */
export async function getSessionUser(
  db: DB,
  token: string,
): Promise<(PublicUser & { expiresAt: number; renewed: boolean }) | null> {
  const row = await db
    .selectFrom("sessions")
    .innerJoin("users", "users.id", "sessions.user_id")
    // All of them: a preview whose database lacks the newest column must still let people in.
    .selectAll("users")
    .select(["sessions.id as sessionId", "sessions.expires_at"])
    .where("sessions.id", "=", hashToken(token))
    .executeTakeFirst();
  if (!row) return null;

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
  return { id: row.id, username: row.username, role: row.role, ...mustChange(row), expiresAt, renewed };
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
export async function requireUser(): Promise<PublicUser> {
  const token = await readSessionToken();
  const user = token ? await getSessionUser(await getDb(), token) : null;
  if (!user) throw new HttpError(401, "Authentication required");
  if (token && user.renewed) await setSessionCookie(token, user.expiresAt);
  return { id: user.id, username: user.username, role: user.role, ...(user.must_change_password && { must_change_password: true }) };
}
