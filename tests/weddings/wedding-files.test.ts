/** The folder each wedding's receipts are kept in. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/server/db";
import { acrossEvents } from "@/server/db/event-scope";
import { getFileStore } from "@/server/file-store";
import { moveOldFiles } from "@/features/attachments/server/wedding-files";
import { TEST_EVENT_ID, signIn, addWedding } from "../support/accounts";

beforeEach(signIn);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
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
