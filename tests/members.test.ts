/** Members: who may manage them, temporary passwords, and what each role can do. Invite links: invites.test.ts. */
import { sql } from "kysely";
import { beforeEach, describe, expect, it, vi, afterEach } from "vitest";

import { createUser } from "@/server/auth/new-accounts";
import { setMaster } from "@/server/auth/master";
import { TEMP_PASSWORD_MS, temporaryPassword } from "@/server/auth/temporary-password";
import { getDb } from "@/server/db";

import { MASTER_USERNAME, TEST_USER, addWedding, call, cookieJar, signIn, signInAs, type Routes } from "./helpers";

const r = async () => ({
  login: (await import("@/app/api/auth/login/route")) as Routes,
  me: (await import("@/app/api/auth/me/route")) as Routes,
  password: (await import("@/app/api/auth/password/route")) as Routes,
  members: (await import("@/app/api/v1/members/route")) as Routes,
  member: (await import("@/app/api/v1/members/[id]/route")) as Routes,
  reset: (await import("@/app/api/v1/members/[id]/password/route")) as Routes,
  tasks: (await import("@/app/api/v1/tasks/route")) as Routes,
  history: (await import("@/app/api/v1/history/route")) as Routes,
  weddings: (await import("@/app/api/v1/weddings/route")) as Routes,
});
const at = (id: number, body?: object) => ({ params: { id: String(id) }, body });

async function ok(routes: Routes, method: keyof Routes, options?: Parameters<typeof call>[2]) {
  const result = await call(routes, method, options);
  expect(result.status, JSON.stringify(result.body)).toBe(200);
  return result.body;
}

const OWN = "a password of my own";

/** The admin adds someone, who signs in and chooses their password. */
async function join(username: string, role: string, receipts = "none") {
  const routes = await r();
  const { member, password } = await ok(routes.members, "POST", { body: { username, role, receipts } });
  await enter(username, password);
  await ok(routes.password, "PUT", { body: { new_password: OWN } });
  return member as { id: number };
}

async function enter(username: string, password: string) {
  cookieJar.clear();
  return ok((await r()).login, "POST", { body: { username, password } });
}
const enterAsAdmin = () => enter(TEST_USER.username, TEST_USER.password);

/** Adding people by username is the master account's: here that is the tester, who also owns the wedding. */
beforeEach(async () => {
  await signIn();
  await setMaster(await getDb(), TEST_USER.username);
});
afterEach(() => vi.useRealTimers());

describe("managing members", () => {
  it("only admins may", async () => {
    const routes = await r();
    const target = await join("ana", "viewer");
    await enterAsAdmin();
    for (const role of ["editor", "viewer"]) {
      await join(`some-${role}`, role);
      const refused = [
        await call(routes.members, "GET"),
        await call(routes.members, "POST", { body: { username: "friend", role: "admin" } }),
        await call(routes.member, "PATCH", at(target.id, { role: "admin" })),
        await call(routes.reset, "POST", at(target.id)),
        await call(routes.member, "DELETE", at(target.id)),
      ];
      expect(
        refused.map(({ status }) => status),
        role,
      ).toEqual([403, 403, 403, 403, 403]);
      await enterAsAdmin();
    }
    expect((await ok(routes.members, "GET")).map((member: { username: string }) => member.username)).toEqual([
      "ana",
      "some-editor",
      "some-viewer",
      "tester",
    ]);
  });

  it("grants every role, which counts at once", async () => {
    const routes = await r();
    const { id } = await join("ana", "viewer");
    expect((await call(routes.tasks, "POST", { body: { title: "No" } })).status).toBe(403);

    await enterAsAdmin();
    await ok(routes.member, "PATCH", at(id, { role: "editor" }));
    await enter("ana", OWN);
    await ok(routes.tasks, "POST", { body: { title: "Yes" } });
    expect((await call(routes.members, "GET")).status).toBe(403);

    await enterAsAdmin();
    expect(await ok(routes.member, "PATCH", at(id, { role: "admin" }))).toMatchObject({
      role: "admin",
      receipts: "manage",
    });
    await enter("ana", OWN);
    await ok(routes.members, "GET");
  });

  it("changes the receipts permission; an admin has it all, a viewer only sees", async () => {
    const routes = await r();
    const { id } = await join("ana", "editor");
    await enterAsAdmin();
    expect(await ok(routes.member, "PATCH", at(id, { receipts: "manage" }))).toMatchObject({
      role: "editor",
      receipts: "manage",
    });
    expect(await ok(routes.member, "PATCH", at(id, { role: "viewer" }))).toMatchObject({ receipts: "see" });
    expect((await call(routes.member, "PATCH", at(id, { receipts: "manage" }))).status).toBe(422);
    await enter("ana", OWN);
    expect(await ok(routes.me, "GET")).toMatchObject({ role: "viewer", receipts: "see" });
  });

  it("an admin can't lock themselves out, so there always is one", async () => {
    const routes = await r();
    const { id } = await ok(routes.me, "GET");
    expect((await call(routes.member, "PATCH", at(id, { role: "editor" }))).status).toBe(409);
    expect((await call(routes.member, "DELETE", at(id))).status).toBe(409);
    expect((await call(routes.reset, "POST", at(id))).status).toBe(409);
  });

  it("an admin manages the members, but not their accounts: those are the master account's", async () => {
    const routes = await r();
    const { id } = await join("ana", "viewer");
    await createUser(await getDb(), "dan", OWN, { role: "admin" });
    await addWedding("Irina și Dan", "irina");
    await enter("dan", OWN);
    await ok(routes.member, "PATCH", at(id, { role: "editor" }));
    expect((await call(routes.reset, "POST", at(id))).status).toBe(403);
    // The same answer for a free username and a taken one: it doesn't tell who has an account.
    const answers = [];
    for (const username of ["irina", "nobody"])
      answers.push(await call(routes.members, "POST", { body: { username, role: "viewer" } }));
    expect(answers[0]).toMatchObject({ status: 403 });
    expect(answers[1]).toEqual(answers[0]);
    await ok(routes.member, "DELETE", at(id));
  });

  it("removing someone closes the wedding to them and keeps their account", async () => {
    const routes = await r();
    const { id } = await join("ana", "editor");
    const session = new Map(cookieJar);
    await enterAsAdmin();
    await ok(routes.member, "DELETE", at(id));
    expect((await call(routes.member, "DELETE", at(id))).status).toBe(404);
    cookieJar.clear();
    session.forEach((value, name) => cookieJar.set(name, value));
    expect(await ok(routes.me, "GET")).toMatchObject({ wedding: null, weddings: 0 });
    expect((await call(routes.tasks, "GET")).status).toBe(403);
  });

  it("refuses a taken or odd username", async () => {
    const routes = await r();
    expect(await call(routes.members, "POST", { body: { username: "Tester", role: "viewer" } })).toMatchObject({
      status: 409,
      body: { detail: "They are already a member of this wedding" },
    });
    expect((await call(routes.members, "POST", { body: { username: "ana maria", role: "viewer" } })).status).toBe(422);
  });
});

describe("someone who already has an account", () => {
  const add = async (username: string, more: object = {}) =>
    call((await r()).members, "POST", { body: { username, role: "editor", receipts: "see", ...more } });
  const EXISTING = { existing_account: true };

  it("is added once the master account says so, and keeps their password and their other wedding", async () => {
    const routes = await r();
    await addWedding("Irina și Dan", "irina");

    expect(await add("Irina")).toMatchObject({ status: 409, body: { detail: "This username already has an account" } });
    expect(await ok(routes.members, "GET")).toHaveLength(1);
    expect(await add("Irina", EXISTING)).toMatchObject({
      status: 200,
      body: { password: null, member: { username: "irina", role: "editor", receipts: "see", owner: false } },
    });
    expect((await add("irina", EXISTING)).status).toBe(409);

    await signInAs("irina");
    expect(await ok(routes.weddings, "GET")).toMatchObject([
      { name: "Irina și Dan", mine: true, role: "admin" },
      { mine: false, role: "editor" },
    ]);
  });

  it("must exist, when the master account says they do", async () => {
    expect((await add("nobody", EXISTING)).status).toBe(404);
  });
});

describe("temporary passwords", () => {
  it("are long, random and easy to read", () => {
    const made = Array.from({ length: 200 }, temporaryPassword);
    expect(new Set(made).size).toBe(200);
    for (const password of made) expect(password).toMatch(/^([a-hjkmnp-z2-9]{4}-){3}[a-hjkmnp-z2-9]{4}$/);
  });

  it("open nothing until the person chooses their own password", async () => {
    const routes = await r();
    const { password } = await ok(routes.members, "POST", { body: { username: "ana", role: "editor" } });
    expect(JSON.stringify([await ok(routes.members, "GET"), await ok(routes.history, "GET")])).not.toContain(password);

    expect(await enter("ana", password)).toMatchObject({ must_change_password: true });
    expect(await call(routes.tasks, "GET")).toMatchObject({
      status: 403,
      body: { detail: "Choose your own password first" },
    });
    expect((await call(routes.password, "PUT", { body: { new_password: password } })).status).toBe(422);
    await ok(routes.password, "PUT", { body: { new_password: OWN } });
    await ok(routes.tasks, "GET");
    expect(await ok(routes.me, "GET")).not.toHaveProperty("must_change_password");

    // From now on the current password is needed again.
    expect((await call(routes.password, "PUT", { body: { new_password: "yet another password" } })).status).toBe(422);
    cookieJar.clear();
    expect((await call(routes.login, "POST", { body: { username: "ana", password } })).status).toBe(401);
  });

  it("stop working after 30 days, and a new one replaces them", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const routes = await r();
    const { member, password } = await ok(routes.members, "POST", { body: { username: "ana", role: "viewer" } });
    vi.setSystemTime(Date.now() + TEMP_PASSWORD_MS + 1000);
    cookieJar.clear();
    expect((await call(routes.login, "POST", { body: { username: "ana", password } })).status).toBe(403);

    await enterAsAdmin();
    const again = await ok(routes.reset, "POST", at(member.id));
    expect(again.password).not.toBe(password);
    expect(await enter("ana", again.password)).toMatchObject({ must_change_password: true });
  });

  it("a new one signs the person out everywhere", async () => {
    const routes = await r();
    const { id } = await join("ana", "viewer");
    const session = new Map(cookieJar);
    await enterAsAdmin();
    await ok(routes.reset, "POST", at(id));
    cookieJar.clear();
    session.forEach((value, name) => cookieJar.set(name, value));
    expect((await call(routes.me, "GET")).status).toBe(401);
  });
});

it("the first account is always an admin, the next ones only when asked for", async () => {
  const db = await getDb();
  await db.deleteFrom("sessions").execute();
  await db.deleteFrom("users").execute();
  expect((await createUser(db, "anna", OWN, { role: "viewer" })).role).toBe("admin");
  expect((await createUser(db, "nasii", OWN, { role: "viewer" })).role).toBe("viewer");
  expect((await createUser(db, "mihai", OWN)).role).toBe("editor");
});

it("the oldest account that can edit becomes the admin", async () => {
  const { buildMigrations } = await import("@/server/db/migrations");
  const dialect = process.env.TEST_DATABASE_URL ? "postgres" : "sqlite";
  const db = await getDb();
  await db.deleteFrom("users").where("username", "=", MASTER_USERNAME).execute();
  await createUser(db, "second", OWN);
  await createUser(db, "nasii", OWN, { role: "viewer" });
  const migration = buildMigrations(dialect)["2026_12_23_0005_members"];
  // The roles as they were then, one per account.
  for (const [username, role] of [
    ["tester", "admin"],
    ["second", "editor"],
  ] as const)
    await db.updateTable("users").set({ role }).where("username", "=", username).execute();
  await migration.down!(db);
  await db.deleteFrom("event_members").execute(); // Accounts weren't members of a wedding yet.
  // A view-only account older than both isn't picked.
  await db
    .updateTable("users")
    .set({ id: sql`-1` })
    .where("username", "=", "nasii")
    .execute();
  await migration.up(db);
  const roles = await db.selectFrom("users").select(["username", "role"]).orderBy("username").execute();
  expect(roles).toEqual([
    { username: "nasii", role: "viewer" },
    { username: "second", role: "editor" },
    { username: "tester", role: "admin" },
  ]);

  // With only view-only accounts, the oldest of them does: someone has to manage the rest.
  await migration.down!(db);
  await db.updateTable("users").set({ role: "viewer" }).execute();
  await migration.up(db);
  expect(await db.selectFrom("users").select("username").where("role", "=", "admin").execute()).toEqual([
    { username: "nasii" },
  ]);
});
