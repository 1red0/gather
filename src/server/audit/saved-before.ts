import { refuse } from "@/shared/errors";

import type { Executor } from "./snapshots";

/** Refuses a form that has already added its record: its answer got lost on the way, and it was sent once more. */
export async function refuseSavedBefore(db: Executor, saveId: string): Promise<void> {
  const saved = await db
    .selectFrom("audit_log")
    .select("entity_id")
    .where("save_id", "=", saveId)
    // The form's own record is written last, after a table it needed.
    .orderBy("id", "desc")
    .executeTakeFirst();
  if (saved) throw refuse(409, "savedBefore", { id: saved.entity_id ?? 0 });
}
