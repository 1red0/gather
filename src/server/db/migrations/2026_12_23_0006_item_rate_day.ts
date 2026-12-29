/**
 * The day whose BNR rate an item is converted at, and that rate; both
 * empty for today's rate, which is how every item starts. The same for
 * what is left to pay on it; empty there means the item's own rate.
 */

import { PAID_TABLES } from "@/shared/domain/enums";

import type { AnyDb } from "./ddl";

/** Columns that hold an item's rates: the chosen day and the BNR rate of that day. */
const ITEM_RATE_COLUMNS = [
  ["rate_on", "rate"],
  ["rest_rate_on", "rest_rate"],
] as const;

export async function up(db: AnyDb): Promise<void> {
  for (const table of PAID_TABLES) {
    for (const [day, rate] of ITEM_RATE_COLUMNS) {
      await db.schema.alterTable(table).addColumn(day, "text").execute();
      await db.schema.alterTable(table).addColumn(rate, "double precision").execute();
    }
  }
}

export async function down(db: AnyDb): Promise<void> {
  for (const table of PAID_TABLES) {
    for (const column of ITEM_RATE_COLUMNS.flat()) await db.schema.alterTable(table).dropColumn(column).execute();
  }
}
