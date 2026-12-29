/** Deleting a wedding: who may, and what goes with it. */
import fs from "node:fs";
import fsPromises from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createUser } from "@/server/auth/new-accounts";
import { getDb } from "@/server/db";
import { EVENT_TABLES, acrossEvents } from "@/server/db/event-scope";
import { getFileStore } from "@/server/file-store";
import { call, ok, at } from "../support/api";
import { TEST_USER, TEST_EVENT_ID, signIn, signInAs } from "../support/accounts";

beforeEach(signIn);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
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
    const table = await ok("tables", "POST", { body: { table_type: "guests" } });
    await ok("guests", "POST", {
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
    const venue = await ok("venues", "POST", {
      body: {
        name: "Lac",
        venue_type: "restaurant",
        price_menu_standard: 90,
        payments: [{ paid_on: "2026-12-01", amount: 100, currency: "RON", note: null }],
      },
    });
    await ok("event", "PUT", {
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
    const { id } = await ok("files", "POST", {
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
    await ok("fileComplete", "POST", at(id));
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
    const before = storedFiles().length;
    await plan();
    const first = await count(TEST_EVENT_ID);
    const { id } = await ok("weddings", "POST", { body: { name: "A doua" } });
    await plan();
    expect(storedFiles()).toHaveLength(before + 2);

    expect((await call("wedding", "DELETE", at(id, { name: "a doua" }))).status).toBe(422);
    expect(await count(id)).toBeGreaterThan(0);
    await ok("wedding", "DELETE", at(id, { name: "A doua" }));
    expect(await count(id)).toBe(0);
    expect(await count(TEST_EVENT_ID)).toBe(first);
    expect(storedFiles()).toHaveLength(before + 1);
    // The session falls back to the wedding that is left.
    expect(await ok("me", "GET")).toMatchObject({ wedding: { id: TEST_EVENT_ID }, weddings: 1 });
  });

  it("empties its folder, also of files the database doesn't know, and says so when it can't", async () => {
    const { id } = await ok("weddings", "POST", { body: { name: "A doua" } });
    await plan();
    const key = await keyIn(id);
    const stray = key.replace(/[^/]+$/, "stray.pdf");
    const elsewhere = key.replace(/^weddings\/\d+/, (name) => `${name}9`);
    const store = getFileStore();
    for (const other of [stray, elsewhere]) await store.put(other, PDF, "application/pdf");

    vi.spyOn(console, "error").mockImplementation(() => {});
    const rm = vi.spyOn(fsPromises, "rm").mockRejectedValue(new Error("offline"));
    expect((await call("wedding", "DELETE", at(id, { name: "A doua" }))).status).toBe(502);
    expect(await count(id)).toBeGreaterThan(0);
    rm.mockRestore();

    await ok("wedding", "DELETE", at(id, { name: "A doua" }));
    for (const gone of [key, stray]) expect(await store.read(gone)).toBeNull();
    expect(await store.read(elsewhere)).not.toBeNull();
    await store.remove([elsewhere]);
  });

  it("without a store connected, works only for a wedding with no files", async () => {
    await plan();
    const { id } = await ok("weddings", "POST", { body: { name: "Goală" } });
    vi.stubEnv("VERCEL", "1");
    vi.spyOn(console, "error").mockImplementation(() => {});
    await ok("wedding", "DELETE", at(id, { name: "Goală" }));
    expect((await call("wedding", "DELETE", at(TEST_EVENT_ID, { name: "Nunta" }))).status).toBe(502);
    expect(await count(TEST_EVENT_ID)).toBeGreaterThan(0);
  });

  it("leaves the server usable without any: the first account made from the command line gets a new one", async () => {
    await ok("wedding", "DELETE", at(TEST_EVENT_ID, { name: "Nunta" }));
    await createUser(await getDb(), "ana", TEST_USER.password, { role: "viewer" });
    await signInAs("ana");
    expect(await ok("weddings", "GET")).toMatchObject([{ mine: true, role: "admin" }]);
  });
});
