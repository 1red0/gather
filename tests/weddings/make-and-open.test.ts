/** Making, opening, renaming and leaving weddings: who may. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createUser } from "@/server/auth/new-accounts";
import { setPassword } from "@/server/auth/change-password";
import { getDb } from "@/server/db";
import { WEDDING_HEADER } from "@/shared/domain/weddings";
import { call, ok, at, cookieJar, refusedWith } from "../support/api";
import { TEST_USER, TEST_EVENT_ID, signIn, signInAs, addWedding, idOf, join } from "../support/accounts";

const names = (weddings: Array<{ name: string }>) => weddings.map(({ name }) => name);

beforeEach(signIn);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("a new wedding", () => {
  it("opens empty, with its maker as admin and its date set, and leaves the first as it was", async () => {
    await ok("tasks", "POST", { body: { title: "Book the band" } });
    const { id, palette } = await ok("weddings", "POST", {
      body: { name: "  Ana și Mihai ", date: "2099-06-12" },
    });
    expect(palette).toBe("green");

    expect(await ok("me", "GET")).toMatchObject({
      role: "admin",
      wedding: { id, name: "Ana și Mihai" },
      weddings: 2,
    });
    expect(await ok("tasks", "GET")).toEqual([]);
    expect(await ok("event", "GET")).toMatchObject({ event_date: "2099-06-12" });
    expect(await ok("history", "GET")).toMatchObject([{ entity: "event_details" }, { entity: "tables" }]);
    await ok("tasks", "POST", { body: { title: "In the second" } });
    await ok("palette", "PUT", { body: { palette: "blue" } });

    await ok("openWedding", "POST", at(TEST_EVENT_ID));
    expect((await ok("tasks", "GET")).map(({ title }: { title: string }) => title)).toEqual(["Book the band"]);
    expect(await ok("weddings", "GET")).toMatchObject([
      { id: TEST_EVENT_ID, mine: true, date: null, palette: "green", can_delete: true },
      { id, mine: true, date: "2099-06-12", palette: "blue", owner: TEST_USER.username },
    ]);
  });

  it("has the wedding party table, with 4 seats that can be changed, and the couple sits there once added", async () => {
    const { id } = await ok("weddings", "POST", { body: { name: "Ana și Mihai" } });
    const [table, ...others] = await ok("tables", "GET");
    expect(others).toEqual([]);
    expect(table).toMatchObject({ table_type: "wedding_party", table_number: 1, capacity: 4, occupied: 0, name: null });
    expect(await ok("history", "GET")).toMatchObject([
      { action: "create", entity: "tables", summary: "Added table 1", actor: TEST_USER.username },
    ]);

    await ok("guests", "POST", {
      body: {
        name: "Ana",
        guest_type: "bride",
        guest_side: "none",
        menu_type: "standard",
        plus_one: true,
        partner: { name: "Mihai", menu_type: "standard" },
      },
    });
    expect(await ok("table", "PATCH", at(table.id, { capacity: 6 }))).toMatchObject({ capacity: 6, occupied: 2 });

    // The wedding that was already there gets none.
    await ok("openWedding", "POST", at(TEST_EVENT_ID));
    expect(await ok("tables", "GET")).toEqual([]);
    expect(id).not.toBe(TEST_EVENT_ID);
  });

  it("can be made by someone who only views another one", async () => {
    await createUser(await getDb(), "nasa", TEST_USER.password, { role: "viewer" });
    await signInAs("nasa");
    await ok("weddings", "POST", { body: { name: "Nunta mea" } });
    await ok("tasks", "POST", { body: { title: "Mine to change" } });
    expect(await ok("weddings", "GET")).toMatchObject([
      { name: "Nunta", mine: false, role: "viewer", owner: TEST_USER.username, can_delete: false },
      { name: "Nunta mea", mine: true, role: "admin" },
    ]);
    await ok("openWedding", "POST", at(TEST_EVENT_ID));
    expect((await call("tasks", "POST", { body: { title: "Not here" } })).status).toBe(403);
  });

  it("needs a name", async () => {
    expect((await call("weddings", "POST", { body: { name: "  " } })).status).toBe(422);
    expect(await ok("weddings", "GET")).toHaveLength(1);
  });
});

describe("someone else's wedding", () => {
  it("is not found, whatever is tried on it", async () => {
    const other = await addWedding("Nunta Irinei", "irina");
    for (const [route, method, body] of [
      ["openWedding", "POST"],
      ["leaveWedding", "POST"],
      ["wedding", "PATCH", { name: "Mine" }],
      ["wedding", "DELETE", { name: "Nunta Irinei" }],
    ] as const)
      expect((await call(route, method, at(other, body))).status).toBe(404);
    expect(names(await ok("weddings", "GET"))).toEqual(["Nunta"]);
    await signInAs("irina");
    expect(names(await ok("weddings", "GET"))).toEqual(["Nunta Irinei"]);
  });

  it("can't be renamed or deleted by its editors, nor deleted by its other admins", async () => {
    const other = await addWedding("Nunta Irinei", "irina");
    await join(TEST_USER.username, other, "editor");
    expect((await call("wedding", "PATCH", at(other, { name: "Mine" }))).status).toBe(403);
    await (await getDb()).updateTable("event_members").set({ role: "admin" }).where("event_id", "=", other).execute();
    expect(await ok("wedding", "PATCH", at(other, { name: "Irina și Dan" }))).toMatchObject({
      name: "Irina și Dan",
    });
    expect((await call("wedding", "DELETE", at(other, { name: "Irina și Dan" }))).status).toBe(403);
  });

  it("can be left, and the account stays, with or without another wedding", async () => {
    await createUser(await getDb(), "ana", TEST_USER.password);
    await signInAs("ana");
    await ok("leaveWedding", "POST", at(TEST_EVENT_ID));
    expect(await ok("weddings", "GET")).toEqual([]);
    expect(await ok("me", "GET")).toMatchObject({ role: "viewer", receipts: "none", wedding: null, weddings: 0 });
    expect((await call("tasks", "GET")).status).toBe(403);
    // Signing in still works, to make one of their own.
    expect(await signInAs("ana")).toMatchObject({ palette: "green", weddings: 0 });
    await ok("weddings", "POST", { body: { name: "Nunta Anei" } });
    expect(await ok("tasks", "GET")).toEqual([]);
  });
});

describe("the owner of a wedding", () => {
  it("can't leave it, nor be removed or demoted by another admin", async () => {
    const tester = await idOf(TEST_USER.username);
    expect((await call("leaveWedding", "POST", at(TEST_EVENT_ID))).status).toBe(409);
    await createUser(await getDb(), "ana", TEST_USER.password, { role: "admin" });
    await signInAs("ana");
    expect(await ok("members", "GET")).toMatchObject([
      { username: "ana", owner: false },
      { username: TEST_USER.username, owner: true },
    ]);
    expect((await call("member", "PATCH", at(tester, { role: "viewer" }))).status).toBe(409);
    expect((await call("member", "DELETE", at(tester))).status).toBe(409);
  });

  it("leaves it to its admins when their account is gone: the last of them can delete it, not leave it", async () => {
    await createUser(await getDb(), "ana", TEST_USER.password, { role: "admin" });
    await (await getDb()).deleteFrom("users").where("username", "=", TEST_USER.username).execute();
    await signInAs("ana");
    expect(await ok("weddings", "GET")).toMatchObject([{ mine: false, owner: null, can_delete: true }]);
    expect((await call("leaveWedding", "POST", at(TEST_EVENT_ID))).status).toBe(409);
    await ok("wedding", "DELETE", at(TEST_EVENT_ID, { name: "Nunta" }));
  });
});

describe("a tab that shows another wedding than the one opened last", () => {
  const inWedding = (id: number) => ({ headers: { [WEDDING_HEADER]: String(id) } });

  it("goes on with its own, and so does the other tab", async () => {
    const { id } = await ok("weddings", "POST", { body: { name: "A doua" } });
    await ok("tasks", "POST", { body: { title: "First" }, ...inWedding(TEST_EVENT_ID) });
    expect(await ok("tasks", "GET")).toEqual([]);
    expect(await ok("tasks", "GET", inWedding(id))).toEqual([]);
    expect(await ok("tasks", "GET", inWedding(TEST_EVENT_ID))).toMatchObject([{ title: "First" }]);
    expect(await ok("me", "GET", inWedding(TEST_EVENT_ID))).toMatchObject({ wedding: { id: TEST_EVENT_ID } });
    expect(await ok("me", "GET")).toMatchObject({ wedding: { id } });
  });

  it("has there the role of that wedding, not of the one opened last", async () => {
    await createUser(await getDb(), "nasa", TEST_USER.password, { role: "viewer" });
    await signInAs("nasa");
    await ok("weddings", "POST", { body: { name: "Nunta mea" } });
    expect(await ok("me", "GET", inWedding(TEST_EVENT_ID))).toMatchObject({ role: "viewer" });
    const added = await call("tasks", "POST", { body: { title: "Not here" }, ...inWedding(TEST_EVENT_ID) });
    expect(added).toMatchObject({ status: 403, body: refusedWith("viewOnly") });
  });

  it("is refused a wedding that isn't theirs, or no longer", async () => {
    const other = await addWedding("Nunta Irinei", "irina");
    for (const id of [other, 999_999, "1 or 1=1", "99999999999999999999"])
      expect(await call("tasks", "GET", inWedding(id as number))).toMatchObject({
        status: 403,
        body: refusedWith("noLongerMember"),
      });
    await join(TEST_USER.username, other, "editor");
    await ok("tasks", "GET", inWedding(other));
    await ok("leaveWedding", "POST", { ...at(other), ...inWedding(other) });
    expect((await call("tasks", "GET", inWedding(other))).status).toBe(403);
    // Who they are is still answered, with a wedding that is theirs.
    expect(await ok("me", "GET", inWedding(other))).toMatchObject({ wedding: { id: TEST_EVENT_ID } });
  });

  it("is any wedding for the master account", async () => {
    const other = await addWedding("Nunta Irinei", "irina");
    await (await getDb()).updateTable("users").set({ master: 0 }).execute();
    await (await getDb()).updateTable("users").set({ master: 1 }).where("username", "=", TEST_USER.username).execute();
    expect(await ok("me", "GET", inWedding(other))).toMatchObject({ role: "admin", wedding: { id: other } });
    expect(await ok("me", "GET", inWedding(999_999))).toMatchObject({ wedding: { id: TEST_EVENT_ID } });
  });
});

it("needs a signed-in person who chose their own password", async () => {
  const db = await getDb();
  await createUser(db, "ana", TEST_USER.password);
  await setPassword(db, "ana", TEST_USER.password, { expiresAt: Date.now() + 60_000 });
  await signInAs("ana");
  expect((await call("weddings", "GET")).status).toBe(403);
  cookieJar.clear();
  expect((await call("weddings", "GET")).status).toBe(401);
});
