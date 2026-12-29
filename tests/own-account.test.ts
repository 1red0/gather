/** Deleting one's own account: what it asks for, which weddings go with it, and who can't. */
import { beforeEach, describe, expect, it, onTestFinished } from "vitest";

import { SESSION_COOKIE } from "@/server/auth/cookie";
import { WRONG_CURRENT_PASSWORD } from "@/server/auth/check-password";
import { createUser } from "@/server/auth/new-accounts";
import { setMaster } from "@/server/auth/master";
import { getDb } from "@/server/db";
import { acrossEvents } from "@/server/db/event-scope";

import { ANA, confirmWithGoogle, setUpGoogle, signUpWithGoogle } from "./google-helpers";
import { TEST_EVENT_ID, TEST_USER, addWedding, call, cookieJar, signIn, signInAs, type Routes } from "./helpers";

const account = async () => (await import("@/app/api/auth/account/route")) as Routes;
const look = async () => (await call(await account(), "GET")).body;
const remove = async (delete_weddings: number[], current_password: string | undefined = TEST_USER.password) =>
  call(await account(), "DELETE", { body: { delete_weddings, current_password } });
const usernames = async () =>
  (await (await getDb()).selectFrom("users").select("username").orderBy("username").execute()).map(
    ({ username }) => username,
  );
const weddings = async () =>
  await (await getDb()).selectFrom("events").select(["id", "created_by"]).orderBy("id").execute();

beforeEach(async () => {
  await signIn(); // The tester owns the first wedding.
});

describe("deleting one's own account", () => {
  it("takes the weddings nobody else manages along, with their plan, and leaves everyone else's", async () => {
    const other = await addWedding("Nunta Irinei", "irina");
    const db = await getDb();
    await createUser(db, "nasi", TEST_USER.password, { role: "viewer" });
    const { id } = await db
      .selectFrom("users")
      .select("id")
      .where("username", "=", TEST_USER.username)
      .executeTakeFirstOrThrow();
    await db
      .insertInto("event_members")
      .values({ event_id: other, user_id: id, role: "admin", created_at: 1 })
      .execute();
    await call(await import("@/app/api/v1/tasks/route"), "POST", { body: { title: "Flori" } });

    expect(await look()).toEqual({
      master: false,
      has_password: true,
      confirmed: false,
      weddings: [{ id: TEST_EVENT_ID, name: "Nunta", can_stay: false }],
    });
    // It has to be agreed to, and nobody else's can be named.
    expect((await remove([])).status).toBe(409);
    expect((await remove([TEST_EVENT_ID, other])).status).toBe(409);
    expect(await remove([TEST_EVENT_ID], "not my password")).toMatchObject({
      status: 422,
      body: { detail: WRONG_CURRENT_PASSWORD },
    });
    expect(await usernames()).toContain(TEST_USER.username);

    expect((await remove([TEST_EVENT_ID])).status).toBe(200);
    expect(cookieJar.has(SESSION_COOKIE)).toBe(false);
    expect(await usernames()).toEqual(["irina", "master", "nasi"]);
    expect(await weddings()).toMatchObject([{ id: other }]);
    expect(await acrossEvents(db).selectFrom("tasks").select("id").execute()).toEqual([]);
  });

  it("leaves a wedding to its other admins, or deletes it, as they choose", async () => {
    await createUser(await getDb(), "ana", TEST_USER.password, { role: "admin" });
    const { body: second } = await call(await import("@/app/api/v1/weddings/route"), "POST", {
      body: { name: "A doua" },
    });
    expect((await look()).weddings).toEqual([
      { id: TEST_EVENT_ID, name: "Nunta", can_stay: true },
      { id: second.id, name: "A doua", can_stay: false },
    ]);
    expect((await remove([second.id])).status).toBe(200);
    expect(await weddings()).toEqual([{ id: TEST_EVENT_ID, created_by: null }]);

    // Now nobody owns it and ana is the only one who manages it: it is hers to settle.
    await signInAs("ana");
    expect((await look()).weddings).toEqual([{ id: TEST_EVENT_ID, name: "Nunta", can_stay: false }]);
  });

  it("doesn't count on an admin who is blocked", async () => {
    const db = await getDb();
    await createUser(db, "ana", TEST_USER.password, { role: "admin" });
    await db.updateTable("users").set({ blocked_at: 1 }).where("username", "=", "ana").execute();
    expect((await look()).weddings).toMatchObject([{ can_stay: false }]);
  });

  it("is open to view-only members, whose wedding stays", async () => {
    await createUser(await getDb(), "nasi", TEST_USER.password, { role: "viewer" });
    await signInAs("nasi");
    expect((await look()).weddings).toEqual([]);
    expect((await remove([])).status).toBe(200);
    expect(await weddings()).toHaveLength(1);
  });

  it("isn't for the master account", async () => {
    await setMaster(await getDb(), TEST_USER.username);
    expect(await look()).toMatchObject({ master: true });
    expect((await remove([TEST_EVENT_ID])).status).toBe(409);
    expect(await weddings()).toHaveLength(1);
  });

  it("asks someone without a password to confirm with Google", async () => {
    onTestFinished(setUpGoogle());
    cookieJar.clear();
    await signUpWithGoogle("ana");
    expect(await look()).toMatchObject({ has_password: false, confirmed: false });
    expect((await remove([])).status).toBe(409);
    await confirmWithGoogle(ANA);
    expect((await remove([])).status).toBe(200);
    expect(await usernames()).not.toContain("ana");
  });
});
