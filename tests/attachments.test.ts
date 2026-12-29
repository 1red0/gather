/** Receipts of expenses: who may touch them, what is accepted, undo, clean-up and backups. */
import fs from "node:fs";
import fsPromises from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createUser } from "@/server/auth/new-accounts";
import { setReceiptAccess } from "@/server/auth/memberships";
import { copyFiles } from "@/server/backup-files";
import { createDb, getDb, migrateToLatest } from "@/server/db";
import { copyAllData } from "@/server/db/copy";
import type { ReceiptAccess } from "@/shared/domain/enums";
import { getFileStore, openFolder } from "@/server/file-store";
import { KEEP_REMOVED_MS } from "@/features/attachments/server/purge";

import { call, cookieJar, signIn, type Routes } from "./helpers";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const PDF = Buffer.from("%PDF-1.7 a contract");
const MB = 1024 * 1024;

const r = async () => ({
  login: (await import("@/app/api/auth/login/route")) as Routes,
  me: (await import("@/app/api/auth/me/route")) as Routes,
  venues: (await import("@/app/api/v1/venues/route")) as Routes,
  venue: (await import("@/app/api/v1/venues/[id]/route")) as Routes,
  files: (await import("@/app/api/v1/attachments/route")) as Routes,
  file: (await import("@/app/api/v1/attachments/[id]/route")) as Routes,
  content: (await import("@/app/api/v1/attachments/[id]/content/route")) as Routes,
  complete: (await import("@/app/api/v1/attachments/[id]/complete/route")) as Routes,
  history: (await import("@/app/api/v1/history/route")) as Routes,
  undo: (await import("@/app/api/v1/history/[id]/undo/route")) as Routes,
});
const at = (id: number) => ({ params: { id: String(id) } });

async function ok(routes: Routes, method: keyof Routes, options?: Parameters<typeof call>[2]) {
  const result = await call(routes, method, options);
  expect(result.status, JSON.stringify(result.body)).toBe(200);
  return result.body;
}

/** Sends the file's bytes, as the browser does between starting and completing an upload. */
async function send(id: number, bytes: Uint8Array) {
  const { PUT } = await import("@/app/api/v1/attachments/[id]/content/route");
  return PUT(new Request("http://test.local/", { method: "PUT", body: Buffer.from(bytes) }), {
    params: Promise.resolve({ id: String(id) }),
  });
}

const details = (venue: number, extra: object = {}) => ({
  item_table: "venues",
  item_id: venue,
  file_name: "Contract sală.pdf",
  content_type: "application/pdf",
  size: PDF.length,
  ...extra,
});

async function upload(venue: number, extra: object = {}, bytes: Uint8Array = PDF) {
  const routes = await r();
  const started = await ok(routes.files, "POST", { body: details(venue, { size: bytes.length, ...extra }) });
  expect(started.upload_url).toBe(`/api/v1/attachments/${started.id}/content`);
  expect((await send(started.id, bytes)).status).toBe(200);
  return ok(routes.complete, "POST", at(started.id));
}

const addVenue = async (payments: object[] = []) =>
  ok((await r()).venues, "POST", {
    body: { name: "Lake house", venue_type: "restaurant", price_menu_standard: 90, payments },
  });
const PAYMENT = { paid_on: "2026-12-01", amount: 500, currency: "RON" };

async function signInWith(access: ReceiptAccess, role: "editor" | "viewer" = "editor") {
  const user = { username: `helper-${access}-${role}`, password: "a helper's password" };
  const db = await getDb();
  await createUser(db, user.username, user.password, { role });
  await setReceiptAccess(db, user.username, access);
  cookieJar.clear();
  await ok((await r()).login, "POST", { body: user });
}

beforeEach(signIn);
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("adding and opening", () => {
  it("attaches a file to an expense and to one of its payments, and serves it back", async () => {
    const routes = await r();
    const venue = await addVenue([PAYMENT]);
    const contract = await upload(venue.id);
    const receipt = await upload(venue.id, { payment_id: venue.payments[0].id, file_name: "bon.pdf" });
    expect(contract).toMatchObject({
      item_table: "venues",
      item_id: venue.id,
      payment_id: null,
      file_name: "Contract sală.pdf",
      size: PDF.length,
    });
    expect(await ok(routes.files, "GET")).toEqual([contract, receipt]);
    expect(await ok(routes.files, "GET", { query: `item_table=attires&item_id=${venue.id}` })).toEqual([]);

    const { GET } = await import("@/app/api/v1/attachments/[id]/content/route");
    const response = await GET(new Request("http://test.local/"), {
      params: Promise.resolve({ id: String(contract.id) }),
    });
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toBe("inline; filename*=UTF-8''Contract%20sal%C4%83.pdf");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(Buffer.from(await response.arrayBuffer())).toEqual(PDF);
  });

  it.each([
    ["image/jpeg", [0xff, 0xd8, 0xff, 0xe0]],
    ["image/png", [0x89, 0x50, 0x4e, 0x47]],
    ["image/webp", [...Buffer.from("RIFF1234WEBP")]],
    ["application/msword", [0xd0, 0xcf, 0x11, 0xe0]],
    [DOCX, [0x50, 0x4b, 0x03, 0x04]],
  ])("takes %s", async (content_type, bytes) => {
    const venue = await addVenue();
    expect((await upload(venue.id, { content_type }, Uint8Array.from(bytes))).content_type).toBe(content_type);
  });

  it("refuses other types, and a file that isn't what it says", async () => {
    const routes = await r();
    const venue = await addVenue();
    expect((await call(routes.files, "POST", { body: details(venue.id, { content_type: "text/html" }) })).status).toBe(
      422,
    );
    const started = await ok(routes.files, "POST", { body: details(venue.id) });
    await send(started.id, Buffer.from("<html>not a pdf</html>"));
    expect((await call(routes.complete, "POST", at(started.id))).status).toBe(422);
    expect(await ok(routes.files, "GET")).toEqual([]);
    expect((await call(routes.complete, "POST", at(started.id))).status).toBe(404);
  });

  it("takes 8 MB and nothing over it, whatever size was announced", async () => {
    const routes = await r();
    const venue = await addVenue();
    const full = Buffer.alloc(8 * MB);
    PDF.copy(full);
    expect((await upload(venue.id, {}, full)).size).toBe(8 * MB);
    expect((await call(routes.files, "POST", { body: details(venue.id, { size: 8 * MB + 1 }) })).status).toBe(422);
    const started = await ok(routes.files, "POST", { body: details(venue.id) });
    expect((await send(started.id, Buffer.alloc(8 * MB + 1))).status).toBe(413);
    expect((await call(routes.complete, "POST", at(started.id))).status).toBe(409);
  });

  it("refuses a file for an expense or payment that doesn't exist", async () => {
    const routes = await r();
    const [one, other] = [await addVenue([PAYMENT]), await addVenue()];
    expect((await call(routes.files, "POST", { body: details(999999) })).status).toBe(404);
    expect(
      (await call(routes.files, "POST", { body: details(other.id, { payment_id: one.payments[0].id }) })).status,
    ).toBe(404);
  });
});

describe("permissions", () => {
  it("only the first account has them until others are given", async () => {
    const routes = await r();
    expect((await ok(routes.me, "GET")).receipts).toBe("manage");
    await createUser(await getDb(), "second", "a helper's password");
    cookieJar.clear();
    await ok(routes.login, "POST", { body: { username: "second", password: "a helper's password" } });
    expect((await ok(routes.me, "GET")).receipts).toBe("none");
  });

  it.each([
    ["none", "editor", 403, 403],
    ["see", "editor", 200, 403],
    ["manage", "editor", 200, 200],
    ["see", "viewer", 200, 403],
    ["manage", "viewer", 200, 403],
  ] as const)("%s, as %s", async (access, role, seeing, changing) => {
    const routes = await r();
    const venue = await addVenue();
    const [kept, second] = [await upload(venue.id), await upload(venue.id)];
    const removal = await ok(routes.file, "DELETE", at(second.id));
    await signInWith(access, role);
    expect((await call(routes.files, "GET")).status).toBe(seeing);
    expect((await call(routes.content, "GET", at(kept.id))).status).toBe(seeing);
    expect((await call(routes.files, "POST", { body: details(venue.id) })).status).toBe(changing);
    expect((await call(routes.undo, "POST", at(removal.change_id))).status).toBe(changing);
    expect((await call(routes.file, "DELETE", { ...at(second.id), query: "permanently=true" })).status).toBe(changing);
    expect((await call(routes.file, "DELETE", at(kept.id))).status).toBe(changing);
  });

  it("needs a session", async () => {
    const routes = await r();
    cookieJar.clear();
    expect((await call(routes.files, "GET")).status).toBe(401);
    expect((await call(routes.content, "GET", at(1))).status).toBe(401);
  });

  it("the history says nothing about files to those who can't see them", async () => {
    const routes = await r();
    const venue = await addVenue();
    await upload(venue.id);
    await ok(routes.venue, "DELETE", at(venue.id));
    expect(JSON.stringify(await ok(routes.history, "GET"))).toContain("attachments");
    await signInWith("none");
    const history = await ok(routes.history, "GET");
    expect(JSON.stringify(history)).not.toMatch(/attachments|Contract/);
    expect(history).toHaveLength(2);
  });
});

describe("undo and clean-up", () => {
  it("brings a removed file back", async () => {
    const routes = await r();
    const venue = await addVenue();
    const file = await upload(venue.id);
    const { change_id } = await ok(routes.file, "DELETE", at(file.id));
    expect(await ok(routes.files, "GET")).toEqual([]);
    expect((await call(routes.content, "GET", at(file.id))).status).toBe(404);
    await ok(routes.undo, "POST", at(change_id));
    expect(await ok(routes.files, "GET")).toEqual([file]);
  });

  it("files follow a deleted expense, and a deleted payment, both ways", async () => {
    const routes = await r();
    const venue = await addVenue([PAYMENT]);
    const contract = await upload(venue.id);
    const receipt = await upload(venue.id, { payment_id: venue.payments[0].id });
    await ok(routes.venue, "PATCH", { ...at(venue.id), body: { payments: [] } });
    expect(await ok(routes.files, "GET")).toEqual([contract]);
    await ok(routes.undo, "POST", at((await ok(routes.history, "GET"))[0].id));
    expect(await ok(routes.files, "GET")).toEqual([contract, receipt]);

    await ok(routes.venue, "DELETE", at(venue.id));
    expect(await ok(routes.files, "GET")).toEqual([]);
    await ok(routes.undo, "POST", at((await ok(routes.history, "GET"))[0].id));
    expect(await ok(routes.files, "GET")).toEqual([contract, receipt]);
  });

  it("undoing that an expense was added takes its files along, and redoing brings them back", async () => {
    const routes = await r();
    const venue = await addVenue();
    const added = (await ok(routes.history, "GET"))[0].id;
    const file = await upload(venue.id);
    await ok(routes.undo, "POST", at(added));
    expect(await ok(routes.files, "GET")).toEqual([]);
    await ok(routes.undo, "POST", at((await ok(routes.history, "GET"))[0].id));
    expect(await ok(routes.files, "GET")).toEqual([file]);
  });

  it("doesn't bring a file back for a payment that is gone", async () => {
    const routes = await r();
    const venue = await addVenue([PAYMENT]);
    const receipt = await upload(venue.id, { payment_id: venue.payments[0].id });
    const { change_id } = await ok(routes.file, "DELETE", at(receipt.id));
    await ok(routes.venue, "PATCH", { ...at(venue.id), body: { payments: [] } });
    expect((await call(routes.undo, "POST", at(change_id))).status).toBe(409);
    expect(await ok(routes.files, "GET")).toEqual([]);
  });

  it("deletes a removed file for good after 30 days; its expense can still come back", async () => {
    const routes = await r();
    const [venue, other] = [await addVenue(), await addVenue()];
    const [file, single] = [await upload(venue.id), await upload(other.id)];
    const { change_id } = await ok(routes.file, "DELETE", at(single.id));
    await ok(routes.venue, "DELETE", at(venue.id));
    const deletion = (await ok(routes.history, "GET"))[0].id;
    const db = await getDb();
    const { storage_key } = await db
      .selectFrom("attachments")
      .select("storage_key")
      .where("id", "=", file.id)
      .executeTakeFirstOrThrow();
    expect(await getFileStore().read(storage_key)).not.toBeNull();
    await db
      .updateTable("attachments")
      .set({ removed_at: Date.now() - KEEP_REMOVED_MS - 1000 })
      .where("removed_at", "is not", null)
      .execute();
    await upload(other.id);

    expect(await getFileStore().read(storage_key)).toBeNull();
    expect((await call(routes.undo, "POST", at(change_id))).body.detail).toMatch(/deleted for good/);
    await ok(routes.undo, "POST", at(deletion));
    expect((await ok(routes.venue, "GET", at(venue.id))).name).toBe("Lake house");
  });

  it("deletes a file permanently at once, attached or removed before, and nothing brings it back", async () => {
    const routes = await r();
    const venue = await addVenue();
    const [attached, removed] = [await upload(venue.id), await upload(venue.id)];
    const { change_id } = await ok(routes.file, "DELETE", at(removed.id));
    const db = await getDb();
    const keys = (await db.selectFrom("attachments").select("storage_key").execute()).map((row) => row.storage_key);
    for (const file of [attached, removed])
      await ok(routes.file, "DELETE", { ...at(file.id), query: "permanently=true" });

    for (const key of keys) expect(await getFileStore().read(key)).toBeNull();
    expect(await db.selectFrom("attachments").select("id").execute()).toEqual([]);
    const [latest] = await ok(routes.history, "GET");
    expect(latest.summary).toBe('Permanently deleted file "Contract sală.pdf" from venue "Lake house"');
    for (const id of [latest.id, change_id])
      expect((await call(routes.undo, "POST", at(id))).body.detail).toMatch(/deleted for good/);
    expect((await call(routes.file, "DELETE", { ...at(attached.id), query: "permanently=true" })).status).toBe(404);
  });

  it("says so when the store can't delete a file, and keeps it so it can be tried again", async () => {
    const routes = await r();
    const venue = await addVenue();
    const [file, old] = [await upload(venue.id), await upload(venue.id)];
    await ok(routes.file, "DELETE", at(old.id));
    const db = await getDb();
    await db
      .updateTable("attachments")
      .set({ removed_at: Date.now() - KEEP_REMOVED_MS - 1000 })
      .where("id", "=", old.id)
      .execute();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const rm = vi.spyOn(fsPromises, "rm").mockRejectedValue(new Error("offline"));
    expect((await call(routes.file, "DELETE", { ...at(file.id), query: "permanently=true" })).status).toBe(502);
    expect(await ok(routes.files, "GET")).toEqual([file]);
    // The clean-up of old files, before an upload, doesn't lose track of them either.
    await upload(venue.id);
    expect(await db.selectFrom("attachments").select("id").where("id", "=", old.id).execute()).toHaveLength(1);
    rm.mockRestore();
    await ok(routes.file, "DELETE", { ...at(file.id), query: "permanently=true" });
    await upload(venue.id);
    expect(await db.selectFrom("attachments").select("id").where("id", "=", old.id).execute()).toHaveLength(0);
  });

  it("refuses files over the storage cap, and makes room from removed ones first", async () => {
    vi.stubEnv("ATTACHMENTS_MAX_TOTAL_MB", String((PDF.length * 1.5) / MB));
    const routes = await r();
    const venue = await addVenue();
    const file = await upload(venue.id);
    const refused = await call(routes.files, "POST", { body: details(venue.id) });
    expect(refused.status).toBe(409);
    expect(refused.body.detail).toMatch(/storage for receipts is full/);
    await ok(routes.file, "DELETE", at(file.id));
    await (
      await getDb()
    )
      .updateTable("attachments")
      .set({ removed_at: Date.now() - 2 * 60 * 60 * 1000 })
      .execute();
    await upload(venue.id);
  });
});

it("a backup keeps the files, and restoring puts them back", async () => {
  const venue = await addVenue();
  const file = await upload(venue.id);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "gather-backup-"));
  const backup = createDb({ dialect: "sqlite", location: path.join(folder, "backup.db") });
  try {
    await migrateToLatest(backup, "sqlite");
    await copyAllData(await getDb(), backup, "sqlite");
    const saved = openFolder(path.join(folder, "files"));
    expect(await copyFiles(backup, getFileStore(), saved)).toEqual({ copied: 1, missing: [] });

    const { storage_key } = await backup.selectFrom("attachments").select("storage_key").executeTakeFirstOrThrow();
    await getFileStore().remove([storage_key]);
    expect(await copyFiles(backup, getFileStore(), saved)).toEqual({ copied: 0, missing: [file.file_name] });
    expect(await copyFiles(backup, saved, getFileStore())).toEqual({ copied: 1, missing: [] });
    expect(await ok((await r()).content, "GET", at(file.id))).toBe(PDF.toString());
  } finally {
    await backup.destroy();
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

describe("the store", () => {
  it("on Vercel says when no Blob store is connected", () => {
    expect(() => getFileStore({ NODE_ENV: "production", VERCEL: "1" })).toThrow("File storage is not connected");
  });

  it("never leaves its folder", async () => {
    await expect(getFileStore().read("../test.db")).rejects.toThrow(/outside/);
  });

  it("signs a private upload address for one file, type and size on Vercel Blob", async () => {
    const scope = Buffer.from(
      JSON.stringify({
        storeId: "abc",
        pathname: "receipts/a.pdf",
        operations: ["put"],
        validUntil: Date.now() + 900_000,
      }),
    ).toString("base64url");
    const asked: Array<Record<string, unknown>> = [];
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      asked.push(JSON.parse(String(init.body)));
      return Response.json({
        delegationToken: `${scope}.sig`,
        clientSigningToken: "secret",
        validUntil: Date.now() + 900_000,
      });
    });
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "vercel_blob_rw_abc_secret");
    const url = new URL((await getFileStore().uploadUrl("receipts/a.pdf", "application/pdf", 8 * MB))!);
    // next.config.ts lets the browser connect to this address only.
    expect(`${url.origin}${url.pathname}`).toBe("https://vercel.com/api/blob/");
    expect(url.searchParams.get("pathname")).toBe("receipts/a.pdf");
    expect(asked[0]).toMatchObject({
      pathname: "receipts/a.pdf",
      operations: ["put"],
      allowedContentTypes: ["application/pdf"],
      maximumSizeInBytes: 8 * MB,
    });
    expect(url.href).not.toContain("secret");
  });
});
