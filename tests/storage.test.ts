/** The space for receipts: each wedding's limit, the total, and who may see and change them. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createUser } from "@/server/auth/new-accounts";
import { setMaster } from "@/server/auth/master";
import { getDb } from "@/server/db";
import { acrossEvents } from "@/server/db/event-scope";
import { MB, givenAway, mostToGive, type StorageOverview } from "@/shared/domain/storage";
import { setCurrentLang, tServer } from "@/shared/i18n";

import { TEST_EVENT_ID, TEST_USER, addWedding, call, signIn, signInAs, type Routes } from "./helpers";

const r = async () => ({
  storage: (await import("@/app/api/v1/storage/route")) as Routes,
  overview: (await import("@/app/api/v1/storage/overview/route")) as Routes,
  limit: (await import("@/app/api/v1/weddings/[id]/storage/route")) as Routes,
  venues: (await import("@/app/api/v1/venues/route")) as Routes,
  files: (await import("@/app/api/v1/attachments/route")) as Routes,
});
const OTHER = "irina";

async function ok(routes: Routes, method: keyof Routes, options?: Parameters<typeof call>[2]) {
  const result = await call(routes, method, options);
  expect(result.status, JSON.stringify(result.body)).toBe(200);
  return result.body;
}

/** Notes a file of the given size in a wedding, without its bytes. */
async function keep(eventId: number, mb: number, removed_at: number | null = null) {
  await acrossEvents(await getDb())
    .insertInto("attachments")
    .values({
      event_id: eventId,
      item_table: "venues",
      item_id: 1,
      payment_id: null,
      file_name: "a.pdf",
      content_type: "application/pdf",
      size: mb * MB,
      storage_key: `weddings/${eventId}-1/${crypto.randomUUID()}.pdf`,
      uploaded_by: null,
      created_at: 1,
      removed_at,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any)
    .execute();
}

/** Asks to upload a file of 1 MB to the open wedding. */
async function upload() {
  const routes = await r();
  const venue = await ok(routes.venues, "POST", { body: { name: "Lake house", venue_type: "restaurant" } });
  return call(routes.files, "POST", {
    body: { item_table: "venues", item_id: venue.id, file_name: "a.pdf", content_type: "application/pdf", size: MB },
  });
}

const setLimit = async (id: number, limit_mb: unknown) =>
  call((await r()).limit, "PUT", { params: { id: String(id) }, body: { limit_mb } });
const setTotal = async (total_mb: number) => call((await r()).overview, "PUT", { body: { total_mb } });

async function enterAsMaster() {
  await setMaster(await getDb(), TEST_USER.username);
  await signInAs(TEST_USER.username);
}

beforeEach(async () => {
  vi.stubEnv("SUPPORT_EMAIL", "help@example.com");
  await signIn();
});
afterEach(() => {
  vi.unstubAllEnvs();
  setCurrentLang("en");
});

describe("a wedding's space", () => {
  it("is 128 MB, counts only its own files, and tells its admins who to ask for more", async () => {
    await keep(await addWedding("Nunta Irinei", OTHER), 50);
    await keep(TEST_EVENT_ID, 10);
    await keep(TEST_EVENT_ID, 2, Date.now());
    expect(await ok((await r()).storage, "GET")).toEqual({
      used: 12 * MB,
      removed: 2 * MB,
      limit: 128 * MB,
      contact_email: "help@example.com",
    });
  });

  it("is for its admins only", async () => {
    await createUser(await getDb(), "ana", TEST_USER.password, { role: "editor" });
    await signInAs("ana");
    expect((await call((await r()).storage, "GET")).status).toBe(403);
  });

  it("refuses files once it is full, while other weddings go on", async () => {
    await addWedding("Nunta Irinei", OTHER);
    await keep(TEST_EVENT_ID, 127);
    expect((await upload()).status).toBe(200);
    const refused = await upload();
    expect(refused.status).toBe(409);
    expect(refused.body.detail).toContain("help@example.com");
    setCurrentLang("ro");
    expect(tServer(refused.body.detail)).toMatch(/^Spațiul nunții .* la help@example\.com\.$/);
    await signInAs(OTHER);
    expect((await upload()).status).toBe(200);
  });

  it("makes room from files removed a while ago", async () => {
    await keep(TEST_EVENT_ID, 128, Date.now() - 2 * 60 * 60 * 1000);
    expect((await upload()).status).toBe(200);
  });
});

describe("the master account", () => {
  it("alone sees the whole and changes limits", async () => {
    expect((await call((await r()).overview, "GET")).status).toBe(403);
    expect((await setLimit(TEST_EVENT_ID, 500)).status).toBe(403);
    expect((await setTotal(5000)).status).toBe(403);
  });

  it("gives a wedding another limit, which counts from the next upload", async () => {
    const other = await addWedding("Nunta Irinei", OTHER);
    await keep(TEST_EVENT_ID, 128);
    await enterAsMaster();
    expect((await upload()).status).toBe(409);
    const saved = await setLimit(TEST_EVENT_ID, 200);
    expect(saved.body).toEqual({
      total: 900 * MB,
      used: 128 * MB,
      weddings: [
        { id: TEST_EVENT_ID, used: 128 * MB, limit: 200 * MB },
        { id: other, used: 0, limit: 128 * MB },
      ],
    });
    expect((await upload()).status).toBe(200);
    for (const wrong of [0, 1.5, "10", 901]) expect((await setLimit(TEST_EVENT_ID, wrong)).status).toBe(422);
    expect((await setLimit(99999, 10)).status).toBe(404);
  });

  it("changes the total, which then replaces the server's setting", async () => {
    vi.stubEnv("ATTACHMENTS_MAX_TOTAL_MB", "100");
    await enterAsMaster();
    await keep(TEST_EVENT_ID, 100);
    expect((await upload()).status).toBe(409);
    expect((await setTotal(5000)).body.total).toBe(5000 * MB);
    expect((await setTotal(4000)).body.total).toBe(4000 * MB);
    expect((await upload()).status).toBe(200);
    expect((await setLimit(TEST_EVENT_ID, 3000)).status).toBe(200);
  });
});

describe("how much a wedding can be given", () => {
  const overview = (...weddings: Array<[used: number, limit: number]>): StorageOverview => ({
    total: 900 * MB,
    used: 0,
    weddings: weddings.map(([used, limit], index) => ({ id: index + 1, used: used * MB, limit: limit * MB })),
  });

  it("is the total less what the others were given, or keep when that is more", () => {
    expect(mostToGive(overview([0, 128], [0, 128], [300, 128]), 1)).toBe(900 - 128 - 300);
    expect(givenAway(overview([0, 128], [300, 128]))).toBe(428 * MB);
  });

  it("is never negative", () => {
    expect(mostToGive(overview([0, 128], [0, 800], [0, 800]), 1)).toBe(0);
  });
});
