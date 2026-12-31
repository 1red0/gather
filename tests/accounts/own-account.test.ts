/** Deleting one's own account: what it asks for, which weddings go with it, and who can't. */
import { beforeEach, describe, expect, it, onTestFinished } from "vitest";

import { SESSION_COOKIE } from "@/server/auth/cookie";
import { createUser } from "@/server/auth/new-accounts";
import { setMaster } from "@/server/auth/master";
import { getDb } from "@/server/db";
import { acrossEvents } from "@/server/db/event-scope";

import { ANA, confirmWithGoogle, setUpGoogle, signUpWithGoogle } from "../support/google";
import { call, cookieJar, refusedWith } from "../support/api";
import { TEST_USER, TEST_EVENT_ID, signIn, signInAs, addWedding } from "../support/accounts";
const look = async () => (await call("ownAccount", "GET")).body;
interface Settled {
  leave?: Array<{ id: number; user_id: number }>;
  /** With the name of the first wedding typed. */
  typed?: string;
  password?: string;
}
const remove = async (gone: number[], { leave = [], typed = "Nunta", password = TEST_USER.password }: Settled = {}) =>
  call("ownAccount", "DELETE", {
    body: {
      delete_weddings: gone.map((id) => (id === TEST_EVENT_ID ? { id, name: typed } : { id })),
      leave_weddings: leave,
      current_password: password,
    },
  });
const idOf = async (username: string) =>
  (await (await getDb()).selectFrom("users").select("id").where("username", "=", username).executeTakeFirstOrThrow())
    .id;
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
      .values({ event_id: other, user_id: id, role: "admin", budget: "see", created_at: 1 })
      .execute();
    await call("tasks", "POST", { body: { title: "Flori" } });

    expect(await look()).toEqual({
      master: false,
      has_password: true,
      confirmed: false,
      weddings: [
        {
          id: TEST_EVENT_ID,
          name: "Nunta",
          members: [{ id: await idOf("nasi"), username: "nasi", role: "viewer", can_take: true }],
        },
      ],
    });
    // It has to be agreed to, and nobody else's can be named.
    expect((await remove([])).status).toBe(409);
    expect((await remove([TEST_EVENT_ID, other])).status).toBe(409);
    expect(await remove([TEST_EVENT_ID], { password: "not my password" })).toMatchObject({
      status: 422,
      body: refusedWith("wrongPassword"),
    });
    // The godparents lose their plan with it: as on the Weddings page, its name has to be typed.
    expect(await remove([TEST_EVENT_ID], { typed: "Another" })).toMatchObject({
      status: 422,
      body: refusedWith("wrongWeddingName"),
    });
    expect(await usernames()).toContain(TEST_USER.username);

    expect((await remove([TEST_EVENT_ID])).status).toBe(200);
    expect(cookieJar.has(SESSION_COOKIE)).toBe(false);
    expect(await usernames()).toEqual(["irina", "master", "nasi"]);
    expect(await weddings()).toMatchObject([{ id: other }]);
    expect(await acrossEvents(db).selectFrom("tasks").select("id").execute()).toEqual([]);
  });

  it("leaves a wedding to the member chosen, who owns and manages it from then on", async () => {
    await createUser(await getDb(), "ana", TEST_USER.password, { role: "viewer" });
    const { body: second } = await call("weddings", "POST", { body: { name: "A doua" } });
    const ana = await idOf("ana");
    expect((await look()).weddings).toMatchObject([
      { id: TEST_EVENT_ID, members: [{ username: "ana" }] },
      { id: second.id, name: "A doua", members: [] },
    ]);
    const leave = [{ id: TEST_EVENT_ID, user_id: ana }];
    // Each has to be settled once, and only by leaving it to someone in it.
    expect((await remove([], { leave })).status).toBe(409);
    expect((await remove([TEST_EVENT_ID, second.id], { leave })).status).toBe(409);
    expect((await remove([TEST_EVENT_ID], { leave: [{ id: second.id, user_id: ana }] })).status).toBe(409);
    expect((await remove([second.id], { leave })).status).toBe(200);
    expect(await weddings()).toEqual([{ id: TEST_EVENT_ID, created_by: ana }]);
    await signInAs("ana");
    expect((await call("weddings", "GET")).body).toMatchObject([{ role: "admin", mine: true }]);
  });

  it("leaves it to someone who owns as many as they may without giving them another one", async () => {
    const db = await getDb();
    await createUser(db, "ana", TEST_USER.password, { role: "editor" });
    const ana = await idOf("ana");
    await db.updateTable("users").set({ wedding_limit: 1 }).where("id", "=", ana).execute();
    await signInAs("ana");
    await call("weddings", "POST", { body: { name: "A Anei" } });
    await signInAs(TEST_USER.username);
    expect((await remove([], { leave: [{ id: TEST_EVENT_ID, user_id: ana }] })).status).toBe(200);
    expect((await weddings())[0]).toEqual({ id: TEST_EVENT_ID, created_by: null });

    // Nobody owns it and ana is the only one who manages it: it is hers to settle.
    await signInAs("ana");
    expect((await look()).weddings).toMatchObject([{ id: TEST_EVENT_ID, members: [] }, { name: "A Anei" }]);
  });

  it("can't be left to someone who is blocked", async () => {
    const db = await getDb();
    await createUser(db, "ana", TEST_USER.password, { role: "admin" });
    await db.updateTable("users").set({ blocked_at: 1 }).where("username", "=", "ana").execute();
    expect((await look()).weddings).toMatchObject([{ members: [{ username: "ana", can_take: false }] }]);
    const leave = [{ id: TEST_EVENT_ID, user_id: await idOf("ana") }];
    expect((await remove([], { leave })).status).toBe(409);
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
