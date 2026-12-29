import { waitUntil } from "@vercel/functions";
import type { Kysely, Selectable } from "kysely";

import type { DB } from "@/server/db";
import { acrossEvents } from "@/server/db/event-scope";
import type { Database } from "@/server/db/types";
import type { EventsTable } from "@/server/db/tables/weddings";
import { getFileStore, hasFileStore, type FileStore } from "@/server/file-store";
import { reportError } from "@/server/monitoring";

/*
 * Every wedding has a folder of its own in the file store, so its files stay
 * apart from the others' and can all go when it is deleted.
 */

/** Where every wedding's files were kept together before they had folders. */
const OLD_FOLDER = "receipts/";

/**
 * A wedding's folder. The time it was made is in the name because ids repeat:
 * another database (a developer's, connected to the same store for a backup)
 * also has a wedding 2, and deleting that one must not empty this folder.
 */
export const weddingFolder = ({ id, created_at }: Pick<Selectable<EventsTable>, "id" | "created_at">) =>
  `weddings/${id}-${Number(created_at)}/`;

const fileName = (key: string) => key.slice(key.lastIndexOf("/") + 1);

/** The keys to delete for a file: its own, and the old one in case its move was cut short before that copy went. */
export const everyCopy = (keys: string[]) => [...new Set(keys.flatMap((key) => [key, OLD_FOLDER + fileName(key)]))];

/**
 * Moves the files still in OLD_FOLDER into their weddings' folders. Each is
 * copied, then its row points to the copy, and only then the old one goes: it
 * can be opened all along, and a move cut short is picked up by the next run.
 */
export async function moveOldFiles(db: Kysely<Database>, store: FileStore): Promise<void> {
  const all = acrossEvents(db);
  const old = await all
    .selectFrom("attachments")
    .innerJoin("events", "events.id", "attachments.event_id")
    .select(["attachments.id", "storage_key", "content_type", "events.id as event_id", "events.created_at"])
    .where("storage_key", "like", `${OLD_FOLDER}%`)
    // Not one that is still being uploaded: its address can't change.
    .where((eb) => eb.or([eb("removed_at", "is", null), eb("removed_at", "!=", eb.ref("attachments.created_at"))]))
    .orderBy("attachments.id")
    .execute();
  for (const { id, storage_key: from, content_type, event_id, created_at } of old) {
    const to = weddingFolder({ id: event_id, created_at }) + fileName(from);
    try {
      if (!(await store.copy(from, to, content_type))) continue;
      await all
        .updateTable("attachments")
        .set({ storage_key: to })
        .where("id", "=", id)
        .where("storage_key", "=", from)
        .execute();
      const now = await all.selectFrom("attachments").select("storage_key").where("id", "=", id).executeTakeFirst();
      // Gone: deleted for good in the meantime, so the copy goes too.
      await store.remove(now?.storage_key === to ? [from] : [from, to]);
    } catch (error) {
      reportError("Could not move a receipt file to its wedding's folder", error);
    }
  }
}

let moved = false;

/** Runs moveOldFiles() once per server, without keeping the request that started it waiting. */
export function moveOldFilesOnce(db: DB): void {
  if (moved || !hasFileStore()) return;
  moved = true;
  waitUntil(
    moveOldFiles(db, getFileStore()).catch((error: unknown) =>
      reportError("Could not look for receipt files to move", error),
    ),
  );
}
