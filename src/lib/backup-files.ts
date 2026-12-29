import type { DB } from "@/lib/db";
import { acrossEvents } from "@/lib/db/event-scope";
import type { FileStore } from "@/lib/file-store";

/** Where a backup keeps the receipts: a folder next to its database file. */
export const filesFolder = (backupFile: string) => `${backupFile}-files`;

/** Every file the receipts in a database point to; `attached` is false for removed ones that Undo could bring back. */
export async function storedFiles(
  db: DB,
): Promise<Array<{ key: string; type: string; name: string; attached: boolean }>> {
  const rows = await acrossEvents(db)
    .selectFrom("attachments")
    .select(["storage_key", "content_type", "file_name", "removed_at"])
    .orderBy("id")
    .execute();
  return rows.map((row) => ({
    key: row.storage_key,
    type: row.content_type,
    name: row.file_name,
    attached: row.removed_at == null,
  }));
}

/**
 * Copies the receipts listed in `db` from one store to another, under the
 * same keys. Returns how many were copied, and the names of attached files
 * the source doesn't have.
 */
export async function copyFiles(
  db: DB,
  from: FileStore,
  to: FileStore,
): Promise<{ copied: number; missing: string[] }> {
  let copied = 0;
  const missing: string[] = [];
  for (const { key, type, name, attached } of await storedFiles(db)) {
    const file = await from.read(key);
    if (file) {
      await to.put(key, new Uint8Array(await new Response(file.stream).arrayBuffer()), type);
      copied += 1;
    } else if (attached) {
      missing.push(name);
    }
  }
  return { copied, missing };
}
