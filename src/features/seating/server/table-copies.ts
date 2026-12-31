import { audited } from "@/server/audit/record";
import type { DB } from "@/server/db";
import type { TableCopy } from "@/shared/domain/schemas/tables";
import { itemAt } from "@/shared/item-at";

import { tracked, type WithChange } from "./room-changes";
import { getTable, summarizeTables, tableLabel, type TableSummary } from "./table-summary";
import { ensureSingleTableType, lowestFree, takenNumbers } from "./tables";

/** Adds a table like this one, with nobody at it, where `at` says. Without a place, the plan finds one. */
export async function copyTable(db: DB, id: number, { at }: TableCopy): Promise<WithChange<{ table: TableSummary }>> {
  return tracked(db, async (trx, change) => {
    const { table_type, capacity, plan_shape, plan_rotation } = await getTable(trx, id);
    await ensureSingleTableType(trx, table_type);
    return audited(trx, { action: "create", entity: "tables", refs: [], onRecorded: change.record }, async () => {
      const table = await trx
        .insertInto("tables")
        .values({
          table_type,
          capacity,
          table_number: lowestFree(await takenNumbers(trx, null)),
          plan_shape,
          plan_rotation: at ? plan_rotation : null,
          plan_x: at?.x ?? null,
          plan_y: at?.y ?? null,
        })
        .returningAll()
        .executeTakeFirstOrThrow();
      return {
        result: { table: itemAt(await summarizeTables(trx, [table]), 0) },
        summary: `Added ${tableLabel(table)}`,
        entityId: table.id,
        created: [{ table: "tables", id: table.id }],
      };
    });
  });
}
