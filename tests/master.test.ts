/**
 * The master account: who becomes it, that it reaches every wedding and every
 * account, and that nobody else does or can get at it.
 */
import { beforeEach, describe, expect, it } from "vitest";

import { createSession, getSessionUser } from "@/server/auth/session";
import { BLOCKED_MESSAGE } from "@/server/auth/check-password";
import { createUser } from "@/server/auth/new-accounts";
import { deleteUser, setMaster } from "@/server/auth/master";
import { getDb } from "@/server/db";
import { chooseMaster } from "@/server/db/master";
import { getInvitation } from "@/features/weddings/server/invites";

import {
  MASTER_USERNAME,
  TEST_EVENT_ID,
  TEST_USER,
  addWedding,
  call,
  cookieJar,
  signIn,
  signInAs,
  type Routes,
} from "./helpers";

const r = async () => ({
  accounts: (await import("@/app/api/v1/accounts/route")) as Routes,
  account: (await import("@/app/api/v1/accounts/[id]/route")) as Routes,
  password: (await import("@/app/api/v1/accounts/[id]/password/route")) as Routes,
  weddings: (await import("@/app/api/v1/weddings/route")) as Routes,
  wedding: (await import("@/app/api/v1/weddings/[id]/route")) as Routes,
  open: (await import("@/app/api/v1/weddings/[id]/open/route")) as Routes,
  leave: (await import("@/app/api/v1/weddings/[id]/leave/route")) as Routes,
  login: (await import("@/app/api/auth/login/route")) as Routes,
  invites: (await import("@/app/api/v1/invites/route")) as Routes,
  me: (await import("@/app/api/auth/me/route")) as Routes,
  members: (await import("@/app/api/v1/members/route")) as Routes,
  member: (await import("@/app/api/v1/members/[id]/route")) as Routes,
  reset: (await import("@/app/api/v1/members/[id]/password/route")) as Routes,
  owner: (await import("@/app/api/v1/members/[id]/owner/route")) as Routes,
  access: (await import("@/app/api/v1/accounts/[id]/weddings/[weddingId]/route")) as Routes,
  history: (await import("@/app/api/v1/history/route")) as Routes,
  tasks: (await import("@/app/api/v1/tasks/route")) as Routes,
  files: (await import("@/app/api/v1/attachments/route")) as Routes,
});
const at = (id: number, body?: object) => ({ params: { id: String(id) }, body });

async function ok(routes: Routes, method: keyof Routes, options?: Parameters<typeof call>[2]) {
  const result = await call(routes, method, options);
  expect(result.status, JSON.stringify(result.body)).toBe(200);
  return result.body;
}

const idOf = async (username: string) =>
  (await (await getDb()).selectFrom("users").select("id").where("username", "=", username).executeTakeFirstOrThrow())
    .id;
const masters = async () =>
  (await (await getDb()).selectFrom("users").select("username").where("master", "=", 1).execute()).map(
    ({ username }) => username,
  );
const noMaster = async () => (await getDb()).updateTable("users").set({ master: 0 }).execute();
const join = async (username: string, eventId: number, role: "admin" | "editor" | "viewer") =>
  (await getDb())
    .insertInto("event_members")
    .values({ event_id: eventId, user_id: await idOf(username), role, created_at: Date.now() })
    .execute();

/** The tester, signed in as the master account. */
async function enterAsMaster() {
  await setMaster(await getDb(), TEST_USER.username);
  await signInAs(TEST_USER.username);
}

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
    const routes = await r();
    const other = await addWedding("Nunta Irinei", "irina");
    await enterAsMaster();
    expect(await ok(routes.weddings, "GET")).toMatchObject([
      { id: TEST_EVENT_ID, mine: true, member: true },
      { id: other, mine: false, member: false, role: "admin", owner: "irina", can_delete: true },
    ]);
    await ok(routes.open, "POST", at(other));
    expect(await ok(routes.me, "GET")).toMatchObject({
      master: true,
      role: "admin",
      receipts: "manage",
      weddings: 2,
      wedding: { id: other },
    });
    await ok(routes.tasks, "POST", { body: { title: "From the master account" } });
    await ok(routes.files, "GET");
    expect((await call(routes.leave, "POST", at(other))).status).toBe(409);
    expect(await ok(routes.wedding, "PATCH", at(other, { name: "Irina și Dan" }))).toMatchObject({
      name: "Irina și Dan",
    });
    // Being there doesn't make it a member.
    expect((await ok(routes.members, "GET")).map(({ username }: { username: string }) => username)).toEqual(["irina"]);
    await ok(routes.wedding, "DELETE", at(other, { name: "Irina și Dan" }));
    expect(await ok(routes.me, "GET")).toMatchObject({ weddings: 1, wedding: { id: TEST_EVENT_ID } });
  });

  it("shows its members that the master account changed something, not whose it is", async () => {
    const routes = await r();
    const other = await addWedding("Nunta Irinei", "irina");
    await enterAsMaster();
    await ok(routes.tasks, "POST", { body: { title: "In its own" } });
    expect(await ok(routes.history, "GET")).toMatchObject([{ actor: TEST_USER.username }]);
    await ok(routes.open, "POST", at(other));
    await ok(routes.tasks, "POST", { body: { title: "As a visitor" } });
    expect(await ok(routes.history, "GET")).toMatchObject([{ actor: "Master account" }]);
  });

  it("is its to manage even where it is a view-only member, and after leaving", async () => {
    const routes = await r();
    const other = await addWedding("Nunta Irinei", "irina");
    await join(TEST_USER.username, other, "viewer");
    await enterAsMaster();
    await ok(routes.open, "POST", at(other));
    await ok(routes.tasks, "POST", { body: { title: "Allowed" } });
    await ok(routes.leave, "POST", at(other));
    await ok(routes.open, "POST", at(other));
  });

  it("can be handed to another of its members, whoever owns it", async () => {
    const routes = await r();
    const other = await addWedding("Nunta Irinei", "irina");
    await createUser(await getDb(), "dan", TEST_USER.password, { role: "viewer", eventId: other });
    await enterAsMaster();
    await ok(routes.open, "POST", at(other));
    // addWedding() gave it to its first member.
    const members = await ok(routes.owner, "POST", at(await idOf("dan")));
    expect(members).toMatchObject([
      { username: "dan", owner: true, role: "admin" },
      { username: "irina", owner: false, role: "admin" },
    ]);
  });

  it("opens none when there is none open and it is in none, and still lists them", async () => {
    const routes = await r();
    await (await getDb()).deleteFrom("event_members").execute();
    await enterAsMaster();
    expect(await ok(routes.me, "GET")).toMatchObject({ master: true, wedding: null, weddings: 1 });
    expect(await ok(routes.weddings, "GET")).toMatchObject([{ id: TEST_EVENT_ID, member: false }]);
  });
});

describe("every account", () => {
  it("is listed with its weddings, made, given a new password and deleted", async () => {
    const routes = await r();
    const other = await addWedding("Nunta Irinei", "irina");
    await enterAsMaster();
    expect(await ok(routes.accounts, "GET")).toMatchObject([
      { username: "irina", master: false, weddings: [{ id: other, name: "Nunta Irinei", role: "admin", owner: true }] },
      { username: MASTER_USERNAME, master: false, weddings: [] },
      { username: TEST_USER.username, master: true, weddings: [{ id: TEST_EVENT_ID }] },
    ]);

    const made = await ok(routes.accounts, "POST", { body: { username: "Radu" } });
    expect(made.account).toMatchObject({
      username: "radu",
      weddings: [],
      temp_password_expires_at: expect.any(Number),
    });
    expect((await call(routes.accounts, "POST", { body: { username: "radu" } })).status).toBe(409);

    const irina = await idOf("irina");
    const { password } = await ok(routes.password, "POST", at(irina));
    expect(await signInAs("irina", password)).toMatchObject({ must_change_password: true });

    await enterAsMaster();
    await ok(routes.account, "DELETE", at(irina));
    expect((await call(routes.account, "DELETE", at(irina))).status).toBe(404);
    // The wedding outlives its owner.
    expect(await ok(routes.weddings, "GET")).toMatchObject([{ id: TEST_EVENT_ID }, { id: other, owner: null }]);
  });

  it("gets a new password on a Members page too, whatever other weddings it opens", async () => {
    const routes = await r();
    await addWedding("Nunta Irinei", "irina");
    await join("irina", TEST_EVENT_ID, "viewer");
    const irina = await idOf("irina");
    expect((await call(routes.reset, "POST", at(irina))).status).toBe(403);
    await enterAsMaster();
    await ok(routes.reset, "POST", at(irina));
  });

  it("is let into any wedding, given another role there and taken out again", async () => {
    const routes = await r();
    const other = await addWedding("Nunta Irinei", "irina");
    await createUser(await getDb(), "ana", TEST_USER.password, { role: "viewer" });
    const ana = await idOf("ana");
    const access = (id: number, weddingId: number, body?: object) => ({
      params: { id: String(id), weddingId: String(weddingId) },
      body,
    });
    await enterAsMaster();
    for (const role of ["viewer", "editor"]) {
      const { weddings } = await ok(routes.access, "PUT", access(ana, other, { role }));
      expect(weddings).toMatchObject([
        { id: TEST_EVENT_ID, role: "viewer" },
        { id: other, role, owner: false },
      ]);
    }
    expect((await ok(routes.access, "DELETE", access(ana, TEST_EVENT_ID))).weddings).toMatchObject([{ id: other }]);
    // Owners stay admins, and there has to be such a wedding.
    const irina = await idOf("irina");
    expect((await call(routes.access, "PUT", access(irina, other, { role: "viewer" }))).status).toBe(409);
    expect((await call(routes.access, "DELETE", access(irina, other))).status).toBe(409);
    expect((await call(routes.access, "PUT", access(ana, 9999, { role: "viewer" }))).status).toBe(404);

    await signInAs("irina");
    expect((await call(routes.access, "PUT", access(ana, other, { role: "admin" }))).status).toBe(403);
    expect((await call(routes.access, "DELETE", access(ana, other))).status).toBe(403);
  });

  it("is kept out while it is blocked, and comes back to its weddings after", async () => {
    const routes = await r();
    const other = await addWedding("Nunta Irinei", "irina");
    const irina = await idOf("irina");
    await signInAs("irina");
    const { token } = await ok(routes.invites, "POST", { body: { role: "admin", receipts: "none" } });
    const session = new Map(cookieJar);

    await enterAsMaster();
    expect(await ok(routes.account, "PATCH", at(irina, { blocked: true }))).toMatchObject({
      username: "irina",
      blocked_at: expect.any(Number),
      weddings: [{ id: other, owner: true }],
    });

    // The browser they were signed in with, signing in again, and the link they made.
    const master = new Map(cookieJar);
    cookieJar.clear();
    session.forEach((value, name) => cookieJar.set(name, value));
    expect((await call(routes.me, "GET")).status).toBe(401);
    cookieJar.clear();
    expect(
      await call(routes.login, "POST", { body: { username: "irina", password: TEST_USER.password } }),
    ).toMatchObject({ status: 403, body: { detail: BLOCKED_MESSAGE } });
    // Whoever doesn't know the password isn't told.
    expect(
      (await call(routes.login, "POST", { body: { username: "irina", password: "not her password" } })).status,
    ).toBe(401);
    expect(await getInvitation(await getDb(), token, null)).toBeNull();
    // A session that was starting just as it was blocked.
    const late = await createSession(await getDb(), irina);
    expect(await getSessionUser(await getDb(), late.token)).toBeNull();

    master.forEach((value, name) => cookieJar.set(name, value));
    expect(await ok(routes.account, "PATCH", at(irina, { blocked: false }))).toMatchObject({ blocked_at: null });
    await signInAs("irina");
    expect(await ok(routes.me, "GET")).toMatchObject({ role: "admin", wedding: { id: other } });
  });

  it("is unblocked when it is made the master one from the command line", async () => {
    const db = await getDb();
    await createUser(db, "ana", TEST_USER.password, { role: "viewer" });
    await db.updateTable("users").set({ blocked_at: 1 }).where("username", "=", "ana").execute();
    await setMaster(db, "ana");
    expect(await signInAs("ana")).toMatchObject({ username: "ana" });
  });

  it("but its own stays: it can't delete it, block it or replace its password there", async () => {
    const routes = await r();
    await enterAsMaster();
    const own = await idOf(TEST_USER.username);
    expect((await call(routes.account, "DELETE", at(own))).status).toBe(409);
    expect((await call(routes.password, "POST", at(own))).status).toBe(409);
    expect((await call(routes.account, "PATCH", at(own, { blocked: true }))).status).toBe(409);
  });
});

describe("everybody else", () => {
  it("gets none of it, admins included", async () => {
    const routes = await r();
    const other = await addWedding("Nunta Irinei", "irina");
    const irina = await idOf("irina");
    const refused = [
      await call(routes.accounts, "GET"),
      await call(routes.accounts, "POST", { body: { username: "friend" } }),
      await call(routes.password, "POST", at(irina)),
      await call(routes.account, "DELETE", at(irina)),
      await call(routes.account, "PATCH", at(irina, { blocked: true })),
    ];
    expect(refused.map(({ status }) => status)).toEqual([403, 403, 403, 403, 403]);
    expect((await call(routes.open, "POST", at(other))).status).toBe(404);
    expect(await ok(routes.me, "GET")).not.toHaveProperty("master");
  });

  it("can't take the master account over by being an admin of its only wedding", async () => {
    const routes = await r();
    await createUser(await getDb(), "ana", TEST_USER.password, { role: "admin" });
    const master = await idOf(MASTER_USERNAME);
    await join(MASTER_USERNAME, TEST_EVENT_ID, "admin");
    await signInAs("ana");
    expect((await call(routes.reset, "POST", at(master))).status).toBe(403);
    // Out of the wedding, but the account stays.
    await ok(routes.member, "DELETE", at(master));
    expect(await masters()).toEqual([MASTER_USERNAME]);
  });
});
