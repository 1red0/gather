import { sql } from "kysely";

import type { AnyDb } from "./ddl";

/** Replaces text in the stored rows of every change history entry (both dialects store them as JSON text). */
export async function renameInHistory(db: AnyDb, from: string[], to: string) {
  for (const old of from) {
    await db
      .updateTable("audit_log")
      .set({
        before_rows: sql`replace(before_rows, ${old}, ${to})`,
        after_rows: sql`replace(after_rows, ${old}, ${to})`,
      })
      .where((eb) => eb.or([eb("before_rows", "like", `%${old}%`), eb("after_rows", "like", `%${old}%`)]))
      .execute();
  }
}
