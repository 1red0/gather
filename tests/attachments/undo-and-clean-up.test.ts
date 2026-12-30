/** What happens to a receipt's file when it, its expense or its payment is deleted. */
import fsPromises from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/server/db";
import { getFileStore } from "@/server/file-store";
import { KEEP_REMOVED_MS } from "@/features/attachments/server/purge";
import { call, ok, at } from "../support/api";
import { signIn } from "../support/accounts";
import { PDF, MB, details, upload, addVenue, PAYMENT } from "./uploads";

beforeEach(signIn);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("undo and clean-up", () => {
  it("brings a removed file back", async () => {
    const venue = await addVenue();
    const file = await upload(venue.id);
    const { change_id } = await ok("file", "DELETE", at(file.id));
    expect(await ok("files", "GET")).toEqual([]);
    expect((await call("fileContent", "GET", at(file.id))).status).toBe(404);
    await ok("undo", "POST", at(change_id));
    expect(await ok("files", "GET")).toEqual([file]);
  });

  it("files follow a deleted expense, and a deleted payment, both ways", async () => {
    const venue = await addVenue([PAYMENT]);
    const contract = await upload(venue.id);
    const receipt = await upload(venue.id, { payment_id: venue.payments[0].id });
    await ok("venue", "PATCH", { ...at(venue.id), body: { payments: [] } });
    expect(await ok("files", "GET")).toEqual([contract]);
    await ok("undo", "POST", at((await ok("history", "GET"))[0].id));
    expect(await ok("files", "GET")).toEqual([contract, receipt]);

    expect(await ok("venue", "DELETE", at(venue.id))).toEqual({ ok: true, files: 2 });
    expect(await ok("files", "GET")).toEqual([]);
    await ok("undo", "POST", at((await ok("history", "GET"))[0].id));
    expect(await ok("files", "GET")).toEqual([contract, receipt]);
  });

  it("undoing that an expense was added takes its files along, and redoing brings them back", async () => {
    const venue = await addVenue();
    const added = (await ok("history", "GET"))[0].id;
    const file = await upload(venue.id);
    await ok("undo", "POST", at(added));
    expect(await ok("files", "GET")).toEqual([]);
    await ok("undo", "POST", at((await ok("history", "GET"))[0].id));
    expect(await ok("files", "GET")).toEqual([file]);
  });

  it("doesn't bring a file back for a payment that is gone", async () => {
    const venue = await addVenue([PAYMENT]);
    const receipt = await upload(venue.id, { payment_id: venue.payments[0].id });
    const { change_id } = await ok("file", "DELETE", at(receipt.id));
    await ok("venue", "PATCH", { ...at(venue.id), body: { payments: [] } });
    expect((await call("undo", "POST", at(change_id))).status).toBe(409);
    expect(await ok("files", "GET")).toEqual([]);
  });

  it("deletes a removed file for good after 30 days; its expense can still come back", async () => {
    const [venue, other] = [await addVenue(), await addVenue()];
    const [file, single] = [await upload(venue.id), await upload(other.id)];
    const { change_id } = await ok("file", "DELETE", at(single.id));
    await ok("venue", "DELETE", at(venue.id));
    const deletion = (await ok("history", "GET"))[0].id;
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
    expect((await call("undo", "POST", at(change_id))).body.detail).toMatch(/deleted for good/);
    await ok("undo", "POST", at(deletion));
    expect((await ok("venue", "GET", at(venue.id))).name).toBe("Lake house");
  });

  it("deletes a file permanently at once, attached or removed before, and nothing brings it back", async () => {
    const venue = await addVenue();
    const [attached, removed] = [await upload(venue.id), await upload(venue.id)];
    const { change_id } = await ok("file", "DELETE", at(removed.id));
    const db = await getDb();
    const keys = (await db.selectFrom("attachments").select("storage_key").execute()).map((row) => row.storage_key);
    for (const file of [attached, removed]) await ok("file", "DELETE", { ...at(file.id), query: "permanently=true" });

    for (const key of keys) expect(await getFileStore().read(key)).toBeNull();
    expect(await db.selectFrom("attachments").select("id").execute()).toEqual([]);
    const [latest] = await ok("history", "GET");
    expect(latest.summary).toBe('Permanently deleted file "Contract sală.pdf" from venue "Lake house"');
    for (const id of [latest.id, change_id])
      expect((await call("undo", "POST", at(id))).body.detail).toMatch(/deleted for good/);
    expect((await call("file", "DELETE", { ...at(attached.id), query: "permanently=true" })).status).toBe(404);
  });

  it("says so when the store can't delete a file, and keeps it so it can be tried again", async () => {
    const venue = await addVenue();
    const [file, old] = [await upload(venue.id), await upload(venue.id)];
    await ok("file", "DELETE", at(old.id));
    const db = await getDb();
    await db
      .updateTable("attachments")
      .set({ removed_at: Date.now() - KEEP_REMOVED_MS - 1000 })
      .where("id", "=", old.id)
      .execute();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const rm = vi.spyOn(fsPromises, "rm").mockRejectedValue(new Error("offline"));
    expect((await call("file", "DELETE", { ...at(file.id), query: "permanently=true" })).status).toBe(502);
    expect(await ok("files", "GET")).toEqual([file]);
    // The clean-up of old files, before an upload, doesn't lose track of them either.
    await upload(venue.id);
    expect(await db.selectFrom("attachments").select("id").where("id", "=", old.id).execute()).toHaveLength(1);
    rm.mockRestore();
    await ok("file", "DELETE", { ...at(file.id), query: "permanently=true" });
    await upload(venue.id);
    expect(await db.selectFrom("attachments").select("id").where("id", "=", old.id).execute()).toHaveLength(0);
  });

  it("refuses files over the storage cap, and makes room from removed ones first", async () => {
    vi.stubEnv("ATTACHMENTS_MAX_TOTAL_MB", String((PDF.length * 1.5) / MB));
    const venue = await addVenue();
    const file = await upload(venue.id);
    const refused = await call("files", "POST", { body: details(venue.id) });
    expect(refused.status).toBe(409);
    expect(refused.body.detail).toMatch(/storage for receipts is full/);
    await ok("file", "DELETE", at(file.id));
    await (
      await getDb()
    )
      .updateTable("attachments")
      .set({ removed_at: Date.now() - 2 * 60 * 60 * 1000 })
      .execute();
    await upload(venue.id);
  });
});
