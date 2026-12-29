/** Members: who may manage them, temporary passwords, and what each role can do. Invite links: invites.test.ts. */
import { sql } from "kysely";
import { beforeEach, describe, expect, it, vi, afterEach } from "vitest";

import { createUser } from "@/server/auth/new-accounts";
import { setMaster } from "@/server/auth/master";
import { TEMP_PASSWORD_MS, temporaryPassword } from "@/server/auth/temporary-password";
import { getDb } from "@/server/db";

import { call, ok, at, cookieJar } from "../support/api";
import { TEST_USER, MASTER_USERNAME, signIn, signInAs, addWedding } from "../support/accounts";

const OWN = "a password of my own";

/** The admin adds someone, who signs in and chooses their password. */
async function join(username: string, role: string, receipts = "none") {
  const { member, password } = await ok("members", "POST", { body: { username, role, receipts } });
  await enter(username, password);
  await ok("password", "PUT", { body: { new_password: OWN } });
  return member as { id: number };
}

async function enter(username: string, password: string) {
  cookieJar.clear();
  return ok("login", "POST", { body: { username, password } });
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
    const target = await join("ana", "viewer");
    await enterAsAdmin();
    for (const role of ["editor", "viewer"]) {
      await join(`some-${role}`, role);
      const refused = [
        await call("members", "GET"),
        await call("members", "POST", { body: { username: "friend", role: "admin" } }),
        await call("member", "PATCH", at(target.id, { role: "admin" })),
        await call("memberPassword", "POST", at(target.id)),
        await call("member", "DELETE", at(target.id)),
      ];
      expect(
        refused.map(({ status }) => status),
        role,
      ).toEqual([403, 403, 403, 403, 403]);
      await enterAsAdmin();
    }
    expect((await ok("members", "GET")).map((member: { username: string }) => member.username)).toEqual([
      "ana",
      "some-editor",
      "some-viewer",
      "tester",
    ]);
  });

  it("grants every role, which counts at once", async () => {
    const { id } = await join("ana", "viewer");
    expect((await call("tasks", "POST", { body: { title: "No" } })).status).toBe(403);

    await enterAsAdmin();
    await ok("member", "PATCH", at(id, { role: "editor" }));
    await enter("ana", OWN);
    await ok("tasks", "POST", { body: { title: "Yes" } });
    expect((await call("members", "GET")).status).toBe(403);

    await enterAsAdmin();
    expect(await ok("member", "PATCH", at(id, { role: "admin" }))).toMatchObject({
      role: "admin",
      receipts: "manage",
    });
    await enter("ana", OWN);
    await ok("members", "GET");
  });

  it("changes the receipts permission; an admin has it all, a viewer only sees", async () => {
    const { id } = await join("ana", "editor");
    await enterAsAdmin();
    expect(await ok("member", "PATCH", at(id, { receipts: "manage" }))).toMatchObject({
      role: "editor",
      receipts: "manage",
    });
    expect(await ok("member", "PATCH", at(id, { role: "viewer" }))).toMatchObject({ receipts: "see" });
    expect((await call("member", "PATCH", at(id, { receipts: "manage" }))).status).toBe(422);
    await enter("ana", OWN);
    expect(await ok("me", "GET")).toMatchObject({ role: "viewer", receipts: "see" });
  });

  it("an admin can't lock themselves out, so there always is one", async () => {
    const { id } = await ok("me", "GET");
    expect((await call("member", "PATCH", at(id, { role: "editor" }))).status).toBe(409);
    expect((await call("member", "DELETE", at(id))).status).toBe(409);
    expect((await call("memberPassword", "POST", at(id))).status).toBe(409);
  });

  it("an admin manages the members, but not their accounts: those are the master account's", async () => {
    const { id } = await join("ana", "viewer");
    await createUser(await getDb(), "dan", OWN, { role: "admin" });
    await addWedding("Irina și Dan", "irina");
    await enter("dan", OWN);
    await ok("member", "PATCH", at(id, { role: "editor" }));
    expect((await call("memberPassword", "POST", at(id))).status).toBe(403);
    // The same answer for a free username and a taken one: it doesn't tell who has an account.
    const answers = [];
    for (const username of ["irina", "nobody"])
      answers.push(await call("members", "POST", { body: { username, role: "viewer" } }));
    expect(answers[0]).toMatchObject({ status: 403 });
    expect(answers[1]).toEqual(answers[0]);
    await ok("member", "DELETE", at(id));
  });

  it("removing someone closes the wedding to them and keeps their account", async () => {
    const { id } = await join("ana", "editor");
    const session = new Map(cookieJar);
    await enterAsAdmin();
    await ok("member", "DELETE", at(id));
    expect((await call("member", "DELETE", at(id))).status).toBe(404);
    cookieJar.clear();
    session.forEach((value, name) => cookieJar.set(name, value));
    expect(await ok("me", "GET")).toMatchObject({ wedding: null, weddings: 0 });
    expect((await call("tasks", "GET")).status).toBe(403);
  });

  it("refuses a taken or odd username", async () => {
    expect(await call("members", "POST", { body: { username: "Tester", role: "viewer" } })).toMatchObject({
      status: 409,
      body: { detail: "They are already a member of this wedding" },
    });
    expect((await call("members", "POST", { body: { username: "ana maria", role: "viewer" } })).status).toBe(422);
  });
});

describe("someone who already has an account", () => {
  const add = async (username: string, more: object = {}) =>
    call("members", "POST", { body: { username, role: "editor", receipts: "see", ...more } });
  const EXISTING = { existing_account: true };

  it("is added once the master account says so, and keeps their password and their other wedding", async () => {
    await addWedding("Irina și Dan", "irina");

    expect(await add("Irina")).toMatchObject({ status: 409, body: { detail: "This username already has an account" } });
    expect(await ok("members", "GET")).toHaveLength(1);
    expect(await add("Irina", EXISTING)).toMatchObject({
      status: 200,
      body: { password: null, member: { username: "irina", role: "editor", receipts: "see", owner: false } },
    });
    expect((await add("irina", EXISTING)).status).toBe(409);

    await signInAs("irina");
    expect(await ok("weddings", "GET")).toMatchObject([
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
    const { password } = await ok("members", "POST", { body: { username: "ana", role: "editor" } });
    expect(JSON.stringify([await ok("members", "GET"), await ok("history", "GET")])).not.toContain(password);

    expect(await enter("ana", password)).toMatchObject({ must_change_password: true });
    expect(await call("tasks", "GET")).toMatchObject({
      status: 403,
      body: { detail: "Choose your own password first" },
    });
    expect((await call("password", "PUT", { body: { new_password: password } })).status).toBe(422);
    await ok("password", "PUT", { body: { new_password: OWN } });
    await ok("tasks", "GET");
    expect(await ok("me", "GET")).not.toHaveProperty("must_change_password");

    // From now on the current password is needed again.
    expect((await call("password", "PUT", { body: { new_password: "yet another password" } })).status).toBe(422);
    cookieJar.clear();
    expect((await call("login", "POST", { body: { username: "ana", password } })).status).toBe(401);
  });

  it("stop working after 30 days, and a new one replaces them", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { member, password } = await ok("members", "POST", { body: { username: "ana", role: "viewer" } });
    vi.setSystemTime(Date.now() + TEMP_PASSWORD_MS + 1000);
    cookieJar.clear();
    expect((await call("login", "POST", { body: { username: "ana", password } })).status).toBe(403);

    await enterAsAdmin();
    const again = await ok("memberPassword", "POST", at(member.id));
    expect(again.password).not.toBe(password);
    expect(await enter("ana", again.password)).toMatchObject({ must_change_password: true });
  });

  it("a new one signs the person out everywhere", async () => {
    const { id } = await join("ana", "viewer");
    const session = new Map(cookieJar);
    await enterAsAdmin();
    await ok("memberPassword", "POST", at(id));
    cookieJar.clear();
    session.forEach((value, name) => cookieJar.set(name, value));
    expect((await call("me", "GET")).status).toBe(401);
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
