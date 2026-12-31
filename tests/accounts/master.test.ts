/**
 * The master account: who becomes it, that it reaches every wedding and every
 * account, and that nobody else does or can get at it.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createSession, getSessionUser } from "@/server/auth/session";
import { createUser } from "@/server/auth/new-accounts";
import { deleteUser, setMaster } from "@/server/auth/master";
import { getDb } from "@/server/db";
import { chooseMaster } from "@/server/db/master";
import { getInvitation } from "@/features/weddings/server/invites";

import { at, call, cookieJar, ok, refusedWith } from "../support/api";
import {
  TEST_USER,
  MASTER_USERNAME,
  TEST_EVENT_ID,
  signIn,
  signInAs,
  addWedding,
  idOf,
  join,
  enterAsMaster,
} from "../support/accounts";

const masters = async () =>
  (await (await getDb()).selectFrom("users").select("username").where("master", "=", 1).execute()).map(
    ({ username }) => username,
  );
const noMaster = async () => (await getDb()).updateTable("users").set({ master: 0 }).execute();

beforeEach(signIn);

describe("who it is", () => {
  it("the first person to sign in while there is none, and nobody after", async () => {
    const db = await getDb();
    await createUser(db, "ana", TEST_USER.password, { role: "viewer" });
    expect(await masters()).toEqual([MASTER_USERNAME]);
    await noMaster();
    await signInAs("ana"); // Signing up counts too: it signs them in.
    await signInAs(TEST_USER.username);
    expect(await masters()).toEqual(["ana"]);
  });

  it("on a server that had accounts, the admin from before there were several weddings, even after handing theirs over", async () => {
    const db = await getDb();
    await createUser(db, "ana", TEST_USER.password, { role: "viewer" });
    await createUser(db, "mihai", TEST_USER.password, { role: "admin" });
    await noMaster();
    await db.updateTable("users").set({ role: "admin" }).where("username", "=", "ana").execute();
    await chooseMaster(db);
    expect(await masters()).toEqual(["ana"]);

    // Accounts that never had such a role: the first wedding's first admin.
    await noMaster();
    await db.updateTable("users").set({ role: "viewer" }).execute();
    await chooseMaster(db);
    expect(await masters()).toEqual([TEST_USER.username]);
  });

  it("changes only from the command line, and is never left empty by deleting it", async () => {
    const db = await getDb();
    await setMaster(db, TEST_USER.username);
    expect(await masters()).toEqual([TEST_USER.username]);
    await expect(setMaster(db, "nobody")).rejects.toMatchObject({ status: 404 });
    await expect(deleteUser(db, TEST_USER.username)).rejects.toMatchObject({ status: 409 });
    expect(await masters()).toEqual([TEST_USER.username]);
  });
});

describe("every wedding", () => {
  it("is listed, opened, changed and deleted without being part of it", async () => {
    const other = await addWedding("Nunta Irinei", "irina");
    await enterAsMaster();
    expect(await ok("weddings", "GET")).toMatchObject([
      { id: TEST_EVENT_ID, mine: true, member: true },
      { id: other, mine: false, member: false, role: "admin", owner: "irina", can_delete: true },
    ]);
    await ok("openWedding", "POST", at(other));
    expect(await ok("me", "GET")).toMatchObject({
      master: true,
      role: "admin",
      receipts: "manage",
      weddings: 2,
      wedding: { id: other },
    });
    await ok("tasks", "POST", { body: { title: "From the master account" } });
    await ok("files", "GET");
    expect((await call("leaveWedding", "POST", at(other))).status).toBe(409);
    expect(await ok("wedding", "PATCH", at(other, { name: "Irina și Dan" }))).toMatchObject({
      name: "Irina și Dan",
    });
    // Being there doesn't make it a member.
    expect((await ok("members", "GET")).map(({ username }: { username: string }) => username)).toEqual(["irina"]);
    await ok("wedding", "DELETE", at(other, { name: "Irina și Dan" }));
    expect(await ok("me", "GET")).toMatchObject({ weddings: 1, wedding: { id: TEST_EVENT_ID } });
  });

  it("shows its members that the master account changed something, not whose it is", async () => {
    const other = await addWedding("Nunta Irinei", "irina");
    await enterAsMaster();
    await ok("tasks", "POST", { body: { title: "In its own" } });
    expect(await ok("history", "GET")).toMatchObject([{ actor: TEST_USER.username }]);
    await ok("openWedding", "POST", at(other));
    await ok("tasks", "POST", { body: { title: "As a visitor" } });
    expect(await ok("history", "GET")).toMatchObject([{ actor: "Master account" }]);
  });

  it("is its to manage even where it is a view-only member, and after leaving", async () => {
    const other = await addWedding("Nunta Irinei", "irina");
    await join(TEST_USER.username, other, "viewer");
    await enterAsMaster();
    await ok("openWedding", "POST", at(other));
    await ok("tasks", "POST", { body: { title: "Allowed" } });
    await ok("leaveWedding", "POST", at(other));
    await ok("openWedding", "POST", at(other));
  });

  it("can be handed to another of its members, whoever owns it", async () => {
    const other = await addWedding("Nunta Irinei", "irina");
    await createUser(await getDb(), "dan", TEST_USER.password, { role: "viewer", eventId: other });
    await enterAsMaster();
    await ok("openWedding", "POST", at(other));
    // addWedding() gave it to its first member.
    // At once: it does this for people who can't.
    const given = await ok("weddingOwner", "POST", at(other, { user_id: await idOf("dan"), name: "Nunta Irinei" }));
    expect(given).toMatchObject({ owner: "dan", offered_to: null });
    expect(await ok("members", "GET")).toMatchObject([
      { username: "dan", owner: true, role: "admin" },
      { username: "irina", owner: false, role: "admin" },
    ]);
  });

  it("opens none when there is none open and it is in none, and still lists them", async () => {
    await (await getDb()).deleteFrom("event_members").execute();
    await enterAsMaster();
    expect(await ok("me", "GET")).toMatchObject({ master: true, wedding: null, weddings: 1 });
    expect(await ok("weddings", "GET")).toMatchObject([{ id: TEST_EVENT_ID, member: false }]);
  });
});

describe("every account", () => {
  it("is listed with its weddings, made, given a new password and deleted", async () => {
    const other = await addWedding("Nunta Irinei", "irina");
    await enterAsMaster();
    expect(await ok("accounts", "GET")).toMatchObject([
      { username: "irina", master: false, weddings: [{ id: other, name: "Nunta Irinei", role: "admin", owner: true }] },
      { username: MASTER_USERNAME, master: false, weddings: [] },
      { username: TEST_USER.username, master: true, weddings: [{ id: TEST_EVENT_ID }] },
    ]);

    const made = await ok("accounts", "POST", { body: { username: "Radu" } });
    expect(made.account).toMatchObject({
      username: "radu",
      weddings: [],
      temp_password_expires_at: expect.any(Number),
    });
    expect((await call("accounts", "POST", { body: { username: "radu" } })).status).toBe(409);

    const irina = await idOf("irina");
    const { password } = await ok("accountPassword", "POST", at(irina));
    expect(await signInAs("irina", password)).toMatchObject({ must_change_password: true });

    await enterAsMaster();
    await ok("account", "DELETE", at(irina, { leave_weddings: [] }));
    expect((await call("account", "DELETE", at(irina, { leave_weddings: [] }))).status).toBe(404);
    // The wedding outlives its owner.
    expect(await ok("weddings", "GET")).toMatchObject([{ id: TEST_EVENT_ID }, { id: other, owner: null }]);
  });

  it("gets a new password on a Members page too, whatever other weddings it opens", async () => {
    await addWedding("Nunta Irinei", "irina");
    await join("irina", TEST_EVENT_ID, "viewer");
    const irina = await idOf("irina");
    expect((await call("memberPassword", "POST", at(irina))).status).toBe(403);
    await enterAsMaster();
    await ok("memberPassword", "POST", at(irina));
  });

  it("is let into any wedding, given another role there and taken out again", async () => {
    const other = await addWedding("Nunta Irinei", "irina");
    await createUser(await getDb(), "ana", TEST_USER.password, { role: "viewer" });
    const ana = await idOf("ana");
    const access = (id: number, weddingId: number, body?: object) => ({
      params: { id: String(id), weddingId: String(weddingId) },
      body,
    });
    await enterAsMaster();
    for (const role of ["viewer", "editor"]) {
      const { weddings } = await ok("accountWedding", "PUT", access(ana, other, { role }));
      expect(weddings).toMatchObject([
        { id: TEST_EVENT_ID, role: "viewer" },
        { id: other, role, owner: false },
      ]);
    }
    expect((await ok("accountWedding", "DELETE", access(ana, TEST_EVENT_ID))).weddings).toMatchObject([{ id: other }]);
    // Owners stay admins, and there has to be such a wedding.
    const irina = await idOf("irina");
    expect((await call("accountWedding", "PUT", access(irina, other, { role: "viewer" }))).status).toBe(409);
    expect((await call("accountWedding", "DELETE", access(irina, other))).status).toBe(409);
    expect((await call("accountWedding", "PUT", access(ana, 9999, { role: "viewer" }))).status).toBe(404);

    await signInAs("irina");
    expect((await call("accountWedding", "PUT", access(ana, other, { role: "admin" }))).status).toBe(403);
    expect((await call("accountWedding", "DELETE", access(ana, other))).status).toBe(403);
  });

  it("is kept out while it is blocked, and comes back to its weddings after", async () => {
    const other = await addWedding("Nunta Irinei", "irina");
    const irina = await idOf("irina");
    await signInAs("irina");
    const { token } = await ok("invites", "POST", { body: { role: "admin", receipts: "none" } });
    const session = new Map(cookieJar);

    await enterAsMaster();
    expect(await ok("account", "PATCH", at(irina, { blocked: true }))).toMatchObject({
      username: "irina",
      blocked_at: expect.any(Number),
      weddings: [{ id: other, owner: true }],
    });

    // The browser they were signed in with, signing in again, and the link they made.
    const master = new Map(cookieJar);
    cookieJar.clear();
    session.forEach((value, name) => cookieJar.set(name, value));
    expect((await call("me", "GET")).status).toBe(401);
    cookieJar.clear();
    expect(await call("login", "POST", { body: { username: "irina", password: TEST_USER.password } })).toMatchObject({
      status: 403,
      body: refusedWith("accountBlocked"),
    });
    vi.stubEnv("SUPPORT_EMAIL", "help@example.com");
    expect((await call("login", "POST", { body: { username: "irina", password: TEST_USER.password } })).body).toEqual(
      refusedWith("accountBlockedWrite", { email: "help@example.com" }),
    );
    vi.unstubAllEnvs();
    // Whoever doesn't know the password isn't told.
    expect((await call("login", "POST", { body: { username: "irina", password: "not her password" } })).status).toBe(
      401,
    );
    expect(await getInvitation(await getDb(), token, null)).toBeNull();
    // A session that was starting just as it was blocked.
    const late = await createSession(await getDb(), irina);
    expect(await getSessionUser(await getDb(), late.token)).toBeNull();

    master.forEach((value, name) => cookieJar.set(name, value));
    expect(await ok("account", "PATCH", at(irina, { blocked: false }))).toMatchObject({ blocked_at: null });
    await signInAs("irina");
    expect(await ok("me", "GET")).toMatchObject({ role: "admin", wedding: { id: other } });
  });

  it("is unblocked when it is made the master one from the command line", async () => {
    const db = await getDb();
    await createUser(db, "ana", TEST_USER.password, { role: "viewer" });
    await db.updateTable("users").set({ blocked_at: 1 }).where("username", "=", "ana").execute();
    await setMaster(db, "ana");
    expect(await signInAs("ana")).toMatchObject({ username: "ana" });
  });

  it("says who takes over a wedding that a deleted account leaves without an admin", async () => {
    const db = await getDb();
    const other = await addWedding("Nunta Irinei", "irina");
    await createUser(db, "dan", TEST_USER.password, { role: "editor", eventId: other });
    await createUser(db, "ana", TEST_USER.password, { role: "viewer" });
    await enterAsMaster();
    const irina = await idOf("irina");
    const remove = async (leave_weddings: Array<{ id: number; user_id: number }>) =>
      call("account", "DELETE", at(irina, { leave_weddings }));
    expect(await remove([])).toMatchObject({ status: 409, body: refusedWith("needsNewAdmin") });
    // Not to someone who isn't in it.
    expect((await remove([{ id: other, user_id: await idOf("ana") }])).status).toBe(409);
    expect((await remove([{ id: other, user_id: await idOf("dan") }])).status).toBe(200);
    expect(await ok("weddings", "GET")).toContainEqual(expect.objectContaining({ id: other, owner: "dan" }));
    await signInAs("dan");
    expect(await ok("weddings", "GET")).toMatchObject([{ id: other, role: "admin", mine: true }]);
  });

  it("but its own stays: it can't delete it, block it or replace its password there", async () => {
    await enterAsMaster();
    const own = await idOf(TEST_USER.username);
    expect((await call("account", "DELETE", at(own, { leave_weddings: [] }))).status).toBe(409);
    expect((await call("accountPassword", "POST", at(own))).status).toBe(409);
    expect((await call("account", "PATCH", at(own, { blocked: true }))).status).toBe(409);
  });
});

describe("everybody else", () => {
  it("gets none of it, admins included", async () => {
    const other = await addWedding("Nunta Irinei", "irina");
    const irina = await idOf("irina");
    const refused = [
      await call("accounts", "GET"),
      await call("accounts", "POST", { body: { username: "friend" } }),
      await call("accountPassword", "POST", at(irina)),
      await call("account", "DELETE", at(irina, { leave_weddings: [] })),
      await call("account", "PATCH", at(irina, { blocked: true })),
    ];
    expect(refused.map(({ status }) => status)).toEqual([403, 403, 403, 403, 403]);
    expect((await call("openWedding", "POST", at(other))).status).toBe(404);
    expect(await ok("me", "GET")).not.toHaveProperty("master");
  });

  it("can't take the master account over by being an admin of its only wedding", async () => {
    await createUser(await getDb(), "ana", TEST_USER.password, { role: "admin" });
    const master = await idOf(MASTER_USERNAME);
    await join(MASTER_USERNAME, TEST_EVENT_ID, "admin");
    await signInAs("ana");
    expect((await call("memberPassword", "POST", at(master))).status).toBe(403);
    // Out of the wedding, but the account stays.
    await ok("member", "DELETE", at(master));
    expect(await masters()).toEqual([MASTER_USERNAME]);
  });
});
