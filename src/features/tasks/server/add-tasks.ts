import { audited } from "@/server/audit/record";
import type { DB } from "@/server/db";
import type { NewTask } from "@/shared/domain/schemas/tasks";

/** Adds several tasks as one change, so that one Undo takes them all off again. */
export async function addTasks(db: DB, tasks: NewTask[]): Promise<{ added: number; change_id: number | null }> {
  let change_id: number | null = null;
  const onRecorded = (id: number | null) => {
    change_id = id;
  };
  const added = await db.transaction().execute((trx) =>
    audited(trx, { action: "create", entity: "tasks", refs: [], onRecorded }, async () => {
      const rows = await trx.insertInto("tasks").values(tasks).returning("id").execute();
      return {
        result: rows.length,
        summary: `Added ${rows.length} ${rows.length === 1 ? "task" : "tasks"}`,
        created: rows.map(({ id }) => ({ table: "tasks" as const, id })),
      };
    }),
  );
  return { added, change_id };
}
