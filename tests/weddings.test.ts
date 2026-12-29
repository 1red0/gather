/**
 * Making, opening, renaming, leaving and deleting weddings: who may, and what
 * happens to the plan, the members and the other weddings.
 */
import fs from "node:fs";
import fsPromises from "node:fs/promises";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createUser } from "@/server/auth/new-accounts";
import { setOwner } from "@/server/auth/memberships";
import { setPassword } from "@/server/auth/change-password";
import { getDb } from "@/server/db";
import { EVENT_TABLES, acrossEvents } from "@/server/db/event-scope";
import { WEDDING_HEADER } from "@/shared/domain/weddings";
import { getFileStore } from "@/server/file-store";
import { moveOldFiles } from "@/features/attachments/server/wedding-files";

import { TEST_EVENT_ID, TEST_USER, addWedding, call, cookieJar, signIn, signInAs, type Routes } from "./helpers";

const r = async () => ({
  weddings: (await import("@/app/api/v1/weddings/route")) as Routes,
  wedding: (await import("@/app/api/v1/weddings/[id]/route")) as Routes,
  open: (await import("@/app/api/v1/weddings/[id]/open/route")) as Routes,
  leave: (await import("@/app/api/v1/weddings/[id]/leave/route")) as Routes,
  me: (await import("@/app/api/auth/me/route")) as Routes,
  members: (await import("@/app/api/v1/members/route")) as Routes,
  member: (await import("@/app/api/v1/members/[id]/route")) as Routes,
  owner: (await import("@/app/api/v1/members/[id]/owner/route")) as Routes,
  event: (await import("@/app/api/v1/event/route")) as Routes,
  palette: (await import("@/app/api/v1/palette/route")) as Routes,
  history: (await import("@/app/api/v1/history/route")) as Routes,
  tasks: (await import("@/app/api/v1/tasks/route")) as Routes,
  tables: (await import("@/app/api/v1/tables/route")) as Routes,
  table: (await import("@/app/api/v1/tables/[id]/route")) as Routes,
  guests: (await import("@/app/api/v1/guests/route")) as Routes,
  venues: (await import("@/app/api/v1/venues/route")) as Routes,
  files: (await import("@/app/api/v1/attachments/route")) as Routes,
  complete: (await import("@/app/api/v1/attachments/[id]/complete/route")) as Routes,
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
const join = async (username: string, eventId: number, role: "admin" | "editor" | "viewer") =>
  (await getDb())
    .insertInto("event_members")
    .values({ event_id: eventId, user_id: await idOf(username), role, created_at: Date.now() })
    .execute();
const names = (weddings: Array<{ name: string }>) => weddings.map(({ name }) => name);

beforeEach(signIn);
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("a new wedding", () => {
  it("opens empty, with its maker as admin and its date set, and leaves the first as it was", async () => {
    const routes = await r();
    await ok(routes.tasks, "POST", { body: { title: "Book the band" } });
    const { id, palette } = await ok(routes.weddings, "POST", {
      body: { name: "  Ana și Mihai ", date: "2099-06-12" },
    });
    expect(palette).toBe("green");

    expect(await ok(routes.me, "GET")).toMatchObject({
      role: "admin",
      wedding: { id, name: "Ana și Mihai" },
      weddings: 2,
    });
    expect(await ok(routes.tasks, "GET")).toEqual([]);
    expect(await ok(routes.event, "GET")).toMatchObject({ event_date: "2099-06-12" });
    expect(await ok(routes.history, "GET")).toMatchObject([{ entity: "event_details" }, { entity: "tables" }]);
    await ok(routes.tasks, "POST", { body: { title: "In the second" } });
    await ok(routes.palette, "PUT", { body: { palette: "blue" } });

    await ok(routes.open, "POST", at(TEST_EVENT_ID));
    expect((await ok(routes.tasks, "GET")).map(({ title }: { title: string }) => title)).toEqual(["Book the band"]);
    expect(await ok(routes.weddings, "GET")).toMatchObject([
      { id: TEST_EVENT_ID, mine: true, date: null, palette: "green", can_delete: true },
      { id, mine: true, date: "2099-06-12", palette: "blue", owner: TEST_USER.username },
    ]);
  });

  it("has the wedding party table, with 4 seats that can be changed, and the couple sits there once added", async () => {
    const routes = await r();
    const { id } = await ok(routes.weddings, "POST", { body: { name: "Ana și Mihai" } });
    const [table, ...others] = await ok(routes.tables, "GET");
    expect(others).toEqual([]);
    expect(table).toMatchObject({ table_type: "wedding_party", table_number: 1, capacity: 4, occupied: 0, name: null });
    expect(await ok(routes.history, "GET")).toMatchObject([
      { action: "create", entity: "tables", summary: "Added table 1", actor: TEST_USER.username },
    ]);

    await ok(routes.guests, "POST", {
      body: {
        name: "Ana",
        guest_type: "bride",
        guest_side: "none",
        menu_type: "standard",
        plus_one: true,
        partner: { name: "Mihai", menu_type: "standard" },
      },
    });
    expect(await ok(routes.table, "PATCH", at(table.id, { capacity: 6 }))).toMatchObject({ capacity: 6, occupied: 2 });

    // The wedding that was already there gets none.
    await ok(routes.open, "POST", at(TEST_EVENT_ID));
    expect(await ok(routes.tables, "GET")).toEqual([]);
    expect(id).not.toBe(TEST_EVENT_ID);
  });

  it("can be made by someone who only views another one", async () => {
    const routes = await r();
    await createUser(await getDb(), "nasa", TEST_USER.password, { role: "viewer" });
    await signInAs("nasa");
    await ok(routes.weddings, "POST", { body: { name: "Nunta mea" } });
    await ok(routes.tasks, "POST", { body: { title: "Mine to change" } });
    expect(await ok(routes.weddings, "GET")).toMatchObject([
      { name: "Nunta", mine: false, role: "viewer", owner: TEST_USER.username, can_delete: false },
      { name: "Nunta mea", mine: true, role: "admin" },
    ]);
    await ok(routes.open, "POST", at(TEST_EVENT_ID));
    expect((await call(routes.tasks, "POST", { body: { title: "Not here" } })).status).toBe(403);
  });

  it("needs a name", async () => {
    const routes = await r();
    expect((await call(routes.weddings, "POST", { body: { name: "  " } })).status).toBe(422);
    expect(await ok(routes.weddings, "GET")).toHaveLength(1);
  });
});

describe("someone else's wedding", () => {
  it("is not found, whatever is tried on it", async () => {
    const routes = await r();
    const other = await addWedding("Nunta Irinei", "irina");
    for (const [route, method, body] of [
      [routes.open, "POST"],
      [routes.leave, "POST"],
      [routes.wedding, "PATCH", { name: "Mine" }],
      [routes.wedding, "DELETE", { name: "Nunta Irinei" }],
    ] as const)
      expect((await call(route, method, at(other, body))).status).toBe(404);
    expect(names(await ok(routes.weddings, "GET"))).toEqual(["Nunta"]);
    await signInAs("irina");
    expect(names(await ok(routes.weddings, "GET"))).toEqual(["Nunta Irinei"]);
  });

  it("can't be renamed or deleted by its editors, nor deleted by its other admins", async () => {
    const routes = await r();
    const other = await addWedding("Nunta Irinei", "irina");
    await join(TEST_USER.username, other, "editor");
    expect((await call(routes.wedding, "PATCH", at(other, { name: "Mine" }))).status).toBe(403);
    await (await getDb()).updateTable("event_members").set({ role: "admin" }).where("event_id", "=", other).execute();
    expect(await ok(routes.wedding, "PATCH", at(other, { name: "Irina și Dan" }))).toMatchObject({
      name: "Irina și Dan",
    });
    expect((await call(routes.wedding, "DELETE", at(other, { name: "Irina și Dan" }))).status).toBe(403);
  });

  it("can be left, and the account stays, with or without another wedding", async () => {
    const routes = await r();
    await createUser(await getDb(), "ana", TEST_USER.password);
    await signInAs("ana");
    await ok(routes.leave, "POST", at(TEST_EVENT_ID));
    expect(await ok(routes.weddings, "GET")).toEqual([]);
    expect(await ok(routes.me, "GET")).toMatchObject({ role: "viewer", receipts: "none", wedding: null, weddings: 0 });
    expect((await call(routes.tasks, "GET")).status).toBe(403);
    // Signing in still works, to make one of their own.
    expect(await signInAs("ana")).toMatchObject({ palette: "green", weddings: 0 });
    await ok(routes.weddings, "POST", { body: { name: "Nunta Anei" } });
    expect(await ok(routes.tasks, "GET")).toEqual([]);
  });
});

describe("the owner of a wedding", () => {
  it("can't leave it, nor be removed or demoted by another admin", async () => {
    const routes = await r();
    const tester = await idOf(TEST_USER.username);
    expect((await call(routes.leave, "POST", at(TEST_EVENT_ID))).status).toBe(409);
    await createUser(await getDb(), "ana", TEST_USER.password, { role: "admin" });
    await signInAs("ana");
    expect(await ok(routes.members, "GET")).toMatchObject([
      { username: "ana", owner: false },
      { username: TEST_USER.username, owner: true },
    ]);
    expect((await call(routes.member, "PATCH", at(tester, { role: "viewer" }))).status).toBe(409);
    expect((await call(routes.member, "DELETE", at(tester))).status).toBe(409);
  });

  it("leaves it to its admins when their account is gone: the last of them can delete it, not leave it", async () => {
    const routes = await r();
    await createUser(await getDb(), "ana", TEST_USER.password, { role: "admin" });
    await (await getDb()).deleteFrom("users").where("username", "=", TEST_USER.username).execute();
    await signInAs("ana");
    expect(await ok(routes.weddings, "GET")).toMatchObject([{ mine: false, owner: null, can_delete: true }]);
    expect((await call(routes.leave, "POST", at(TEST_EVENT_ID))).status).toBe(409);
    await ok(routes.wedding, "DELETE", at(TEST_EVENT_ID, { name: "Nunta" }));
  });
});

describe("handing a wedding over", () => {
  it("makes a member its owner and admin, keeps the plan, and lets the one before leave", async () => {
    const routes = await r();
    await ok(routes.tasks, "POST", { body: { title: "Book the band" } });
    await createUser(await getDb(), "ana", TEST_USER.password, { role: "viewer" });
    const ana = await idOf("ana");
    expect(await ok(routes.owner, "POST", at(ana))).toMatchObject([
      { username: "ana", owner: true, role: "admin", receipts: "manage" },
      { username: TEST_USER.username, owner: false, role: "admin" },
    ]);
    // It isn't theirs to take back or delete any more.
    expect((await call(routes.owner, "POST", at(await idOf(TEST_USER.username)))).status).toBe(403);
    expect((await call(routes.wedding, "DELETE", at(TEST_EVENT_ID, { name: "Nunta" }))).status).toBe(403);
    await ok(routes.leave, "POST", at(TEST_EVENT_ID));

    await signInAs("ana");
    expect(await ok(routes.weddings, "GET")).toMatchObject([{ mine: true, owner: "ana", can_delete: true }]);
    expect(await ok(routes.tasks, "GET")).toMatchObject([{ title: "Book the band" }]);
    expect(await ok(routes.members, "GET")).toHaveLength(1);
  });

  it("is for its owner alone, and goes to another member who uses their account", async () => {
    const routes = await r();
    const db = await getDb();
    await createUser(db, "ana", TEST_USER.password, { role: "admin" });
    await createUser(db, "dan", TEST_USER.password, { role: "admin" });
    await addWedding("Irina și Dan", "irina");
    await createUser(db, "nasii", TEST_USER.password, { role: "viewer" });
    await setPassword(db, "nasii", TEST_USER.password, { expiresAt: Date.now() + 60_000 });
    expect((await call(routes.owner, "POST", at(await idOf(TEST_USER.username)))).status).toBe(409);
    expect((await call(routes.owner, "POST", at(await idOf("irina")))).status).toBe(404);
    // Whoever has the temporary password would own the wedding.
    expect((await call(routes.owner, "POST", at(await idOf("nasii")))).status).toBe(409);
    await signInAs("ana");
    expect((await call(routes.owner, "POST", at(await idOf("dan")))).status).toBe(403);

    // Once the owner's account is gone, any admin may say who comes next.
    await db.deleteFrom("users").where("username", "=", TEST_USER.username).execute();
    await ok(routes.owner, "POST", at(await idOf("dan")));
  });

  it("works from the command line, for an owner who can't sign in", async () => {
    const db = await getDb();
    await createUser(db, "ana", TEST_USER.password, { role: "viewer" });
    await setOwner(db, "Ana");
    await expect(setOwner(db, "nobody")).rejects.toThrow('User "nobody" not found');
    await signInAs("ana");
    expect(await ok((await r()).weddings, "GET")).toMatchObject([{ mine: true, role: "admin" }]);
  });
});

const PDF = Buffer.from("%PDF-1.7 a contract");

describe("deleting a wedding", () => {
  const storedFiles = () =>
    fs.existsSync(process.env.ATTACHMENTS_DIR!)
      ? fs
          .readdirSync(process.env.ATTACHMENTS_DIR!, { recursive: true, withFileTypes: true })
          .filter((entry) => entry.isFile())
          .map((entry) => path.join(entry.parentPath, entry.name))
      : [];

  async function plan() {
    const routes = await r();
    const table = await ok(routes.tables, "POST", { body: { table_type: "guests" } });
    await ok(routes.guests, "POST", {
      body: {
        name: "Ana",
        guest_type: "friend",
        guest_side: "bride",
        menu_type: "standard",
        table_id: table.id,
        plus_one: true,
        partner: { name: "Dan", menu_type: "standard" },
      },
    });
    const venue = await ok(routes.venues, "POST", {
      body: {
        name: "Lac",
        venue_type: "restaurant",
        price_menu_standard: 90,
        payments: [{ paid_on: "2026-12-01", amount: 100, currency: "RON", note: null }],
      },
    });
    await ok(routes.event, "PUT", {
      body: {
        event_date: "2099-09-11",
        event_time: null,
        venue_id: venue.id,
        church_venue_id: null,
        church_date: null,
        church_time: null,
        city_hall_venue_id: null,
        city_hall_date: null,
        city_hall_time: null,
      },
    });
    const { id } = await ok(routes.files, "POST", {
      body: {
        item_table: "venues",
        item_id: venue.id,
        file_name: "a.pdf",
        content_type: "application/pdf",
        size: PDF.length,
      },
    });
    const { PUT } = await import("@/app/api/v1/attachments/[id]/content/route");
    await PUT(new Request("http://test.local/", { method: "PUT", body: PDF }), {
      params: Promise.resolve({ id: String(id) }),
    });
    await ok(routes.complete, "POST", at(id));
  }
  const count = async (eventId: number) => {
    const db = acrossEvents(await getDb());
    let total = 0;
    for (const table of EVENT_TABLES)
      total += (await db.selectFrom(table).select("id").where("event_id", "=", eventId).execute()).length;
    return total;
  };

  const keyIn = async (eventId: number) =>
    (
      await acrossEvents(await getDb())
        .selectFrom("attachments")
        .select("storage_key")
        .where("event_id", "=", eventId)
        .executeTakeFirstOrThrow()
    ).storage_key;

  it("takes its plan and files, needs its name, and touches no other wedding", async () => {
    const routes = await r();
    const before = storedFiles().length;
    await plan();
    const first = await count(TEST_EVENT_ID);
    const { id } = await ok(routes.weddings, "POST", { body: { name: "A doua" } });
    await plan();
    expect(storedFiles()).toHaveLength(before + 2);

    expect((await call(routes.wedding, "DELETE", at(id, { name: "a doua" }))).status).toBe(422);
    expect(await count(id)).toBeGreaterThan(0);
    await ok(routes.wedding, "DELETE", at(id, { name: "A doua" }));
    expect(await count(id)).toBe(0);
    expect(await count(TEST_EVENT_ID)).toBe(first);
    expect(storedFiles()).toHaveLength(before + 1);
    // The session falls back to the wedding that is left.
    expect(await ok(routes.me, "GET")).toMatchObject({ wedding: { id: TEST_EVENT_ID }, weddings: 1 });
  });

  it("empties its folder, also of files the database doesn't know, and says so when it can't", async () => {
    const routes = await r();
    const { id } = await ok(routes.weddings, "POST", { body: { name: "A doua" } });
    await plan();
    const key = await keyIn(id);
    const stray = key.replace(/[^/]+$/, "stray.pdf");
    const elsewhere = key.replace(/^weddings\/\d+/, (name) => `${name}9`);
    const store = getFileStore();
    for (const other of [stray, elsewhere]) await store.put(other, PDF, "application/pdf");

    vi.spyOn(console, "error").mockImplementation(() => {});
    const rm = vi.spyOn(fsPromises, "rm").mockRejectedValue(new Error("offline"));
    expect((await call(routes.wedding, "DELETE", at(id, { name: "A doua" }))).status).toBe(502);
    expect(await count(id)).toBeGreaterThan(0);
    rm.mockRestore();

    await ok(routes.wedding, "DELETE", at(id, { name: "A doua" }));
    for (const gone of [key, stray]) expect(await store.read(gone)).toBeNull();
    expect(await store.read(elsewhere)).not.toBeNull();
    await store.remove([elsewhere]);
  });

  it("without a store connected, works only for a wedding with no files", async () => {
    const routes = await r();
    await plan();
    const { id } = await ok(routes.weddings, "POST", { body: { name: "Goală" } });
    vi.stubEnv("VERCEL", "1");
    vi.spyOn(console, "error").mockImplementation(() => {});
    await ok(routes.wedding, "DELETE", at(id, { name: "Goală" }));
    expect((await call(routes.wedding, "DELETE", at(TEST_EVENT_ID, { name: "Nunta" }))).status).toBe(502);
    expect(await count(TEST_EVENT_ID)).toBeGreaterThan(0);
  });

  it("leaves the server usable without any: the first account made from the command line gets a new one", async () => {
    const routes = await r();
    await ok(routes.wedding, "DELETE", at(TEST_EVENT_ID, { name: "Nunta" }));
    await createUser(await getDb(), "ana", TEST_USER.password, { role: "viewer" });
    await signInAs("ana");
    expect(await ok(routes.weddings, "GET")).toMatchObject([{ mine: true, role: "admin" }]);
  });
});

describe("the folders of the weddings' files", () => {
  /** An expense's file as it was kept before weddings had folders. */
  async function oldFile(eventId: number, name: string, row: { created_at?: number; removed_at?: number | null } = {}) {
    const storage_key = `receipts/${name}`;
    await getFileStore().put(storage_key, Buffer.from(`%PDF-${name}`), "application/pdf");
    const { id } = await acrossEvents(await getDb())
      .insertInto("attachments")
      .values({
        event_id: eventId,
        item_table: "venues",
        item_id: 1,
        payment_id: null,
        storage_key,
        file_name: name,
        content_type: "application/pdf",
        size: 9,
        uploaded_by: null,
        created_at: 1,
        removed_at: null,
        ...row,
      })
      .returning("id")
      .executeTakeFirstOrThrow();
    return id;
  }
  const keyOf = async (id: number) =>
    (
      await acrossEvents(await getDb())
        .selectFrom("attachments")
        .select("storage_key")
        .where("id", "=", id)
        .executeTakeFirstOrThrow()
    ).storage_key;
  const textAt = async (key: string) => {
    const file = await getFileStore().read(key);
    return file && new Response(file.stream).text();
  };

  it("are filled with the files from before, removed ones too, but not one still being uploaded", async () => {
    const second = await addWedding("A doua", "ana");
    const [first, other, removed, waiting] = [
      await oldFile(TEST_EVENT_ID, "a.pdf"),
      await oldFile(second, "b.pdf"),
      await oldFile(second, "c.pdf", { removed_at: 2 }),
      await oldFile(second, "d.pdf", { removed_at: 1 }),
    ];
    const db = await getDb();
    await moveOldFiles(db, getFileStore());
    expect(await keyOf(first)).toMatch(new RegExp(`^weddings/${TEST_EVENT_ID}-\\d+/a\\.pdf$`));
    for (const [id, name] of [
      [other, "b.pdf"],
      [removed, "c.pdf"],
    ] as const)
      expect(await keyOf(id)).toMatch(new RegExp(`^weddings/${second}-\\d+/${name}$`));
    for (const [id, name] of [
      [first, "a.pdf"],
      [other, "b.pdf"],
      [removed, "c.pdf"],
    ] as const) {
      expect(await textAt(await keyOf(id))).toBe(`%PDF-${name}`);
      expect(await textAt(`receipts/${name}`)).toBeNull();
    }
    expect(await keyOf(waiting)).toBe("receipts/d.pdf");
  });

  it("a file that can't be moved stays where it is, and moves the next time", async () => {
    const [id, missing] = [await oldFile(TEST_EVENT_ID, "a.pdf"), await oldFile(TEST_EVENT_ID, "gone.pdf")];
    const store = getFileStore();
    await store.remove(["receipts/gone.pdf"]);
    const db = await getDb();
    vi.spyOn(console, "error").mockImplementation(() => {});
    await moveOldFiles(db, { ...store, copy: () => Promise.reject(new Error("offline")) });
    expect(await textAt(await keyOf(id))).toBe("%PDF-a.pdf");
    expect(await keyOf(id)).toBe("receipts/a.pdf");
    await moveOldFiles(db, store);
    expect(await textAt(await keyOf(id))).toBe("%PDF-a.pdf");
    expect(await keyOf(id)).not.toBe("receipts/a.pdf");
    // Nothing to copy: its row isn't pointed at a file that doesn't exist.
    expect(await keyOf(missing)).toBe("receipts/gone.pdf");
  });

  it("no copy is left when a file is deleted while it moves", async () => {
    const id = await oldFile(TEST_EVENT_ID, "a.pdf");
    const db = await getDb();
    const store = getFileStore();
    let copy = "";
    await moveOldFiles(db, {
      ...store,
      async copy(from, to, type) {
        copy = to;
        await store.copy(from, to, type);
        await acrossEvents(db).deleteFrom("attachments").where("id", "=", id).execute();
        return true;
      },
    });
    for (const key of ["receipts/a.pdf", copy]) expect(await textAt(key)).toBeNull();
  });
});

describe("a tab that still shows the wedding that was open before", () => {
  it("is refused, so nothing lands in the wrong wedding", async () => {
    const routes = await r();
    const headers = (id: number) => ({ [WEDDING_HEADER]: String(id) });
    await ok(routes.tasks, "POST", { body: { title: "First" }, headers: headers(TEST_EVENT_ID) });
    const { id } = await ok(routes.weddings, "POST", { body: { name: "A doua" } });
    const stale = await call(routes.tasks, "POST", { body: { title: "Lost" }, headers: headers(TEST_EVENT_ID) });
    expect(stale).toMatchObject({ status: 409, body: { detail: expect.stringContaining("Another wedding") } });
    expect(await ok(routes.tasks, "GET", { headers: headers(id) })).toEqual([]);
    // Choosing a wedding works from such a tab too.
    await ok(routes.open, "POST", { ...at(TEST_EVENT_ID), headers: headers(id) });
  });
});

it("needs a signed-in person who chose their own password", async () => {
  const routes = await r();
  const db = await getDb();
  await createUser(db, "ana", TEST_USER.password);
  await setPassword(db, "ana", TEST_USER.password, { expiresAt: Date.now() + 60_000 });
  await signInAs("ana");
  expect((await call(routes.weddings, "GET")).status).toBe(403);
  cookieJar.clear();
  expect((await call(routes.weddings, "GET")).status).toBe(401);
});
