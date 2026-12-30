/** The people and weddings a test needs, and signing in as them. */
import type { UserRole } from "@/shared/domain/enums";

import { call, cookieJar } from "./api";

export const TEST_USER = { username: "tester", password: "a long test password" };

/** The master account every test starts with; it can't sign in (see setup.ts). */
export const MASTER_USERNAME = "master";

/** The wedding every test starts with, like the one a migrated database has (see setup.ts). */
export const TEST_EVENT_ID = 1;

/** Not imported at the top: opening the database needs what setup.ts sets first. */
async function database() {
  const { getDb } = await import("@/server/db");
  return getDb();
}

async function logIn(username: string, password: string) {
  const result = await call("login", "POST", { body: { username, password } });
  if (result.status !== 200) throw new Error(`Sign-in failed: ${JSON.stringify(result.body)}`);
  return result.body;
}

/** Creates the test user and signs in, so the cookie jar holds a session. */
export async function signIn() {
  const { createUser } = await import("@/server/auth/new-accounts");
  await createUser(await database(), TEST_USER.username, TEST_USER.password);
  await logIn(TEST_USER.username, TEST_USER.password);
}

/** Signs in as someone else; the cookie jar holds their session from here on. */
export async function signInAs(username: string, password = TEST_USER.password) {
  cookieJar.clear();
  return logIn(username, password);
}

/** Makes the test user the master account, and signs in as them. */
export async function enterAsMaster() {
  const { setMaster } = await import("@/server/auth/master");
  await setMaster(await database(), TEST_USER.username);
  await signInAs(TEST_USER.username);
}

export async function idOf(username: string): Promise<number> {
  const db = await database();
  return (await db.selectFrom("users").select("id").where("username", "=", username).executeTakeFirstOrThrow()).id;
}

/** A second wedding, with an account of its own that is its admin; returns the wedding's id. */
export async function addWedding(name: string, username: string): Promise<number> {
  const { createUser } = await import("@/server/auth/new-accounts");
  const db = await database();
  const { id } = await db
    .insertInto("events")
    .values({ name, created_by: null, created_at: Date.now() })
    .returning("id")
    .executeTakeFirstOrThrow();
  await createUser(db, username, TEST_USER.password, { role: "admin", eventId: id });
  return id;
}

/** Makes an account that exists a member of a wedding. */
export async function join(username: string, eventId: number, role: UserRole) {
  const db = await database();
  await db
    .insertInto("event_members")
    .values({ event_id: eventId, user_id: await idOf(username), role, budget: "see", created_at: Date.now() })
    .execute();
}
