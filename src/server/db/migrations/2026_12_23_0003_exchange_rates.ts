/**
 * The BNR rate of each banking day (src/features/expenses/server/exchange-rates.ts).
 */

import type { AnyDb, Ddl } from "./ddl";

export async function up(db: AnyDb, { id }: Ddl): Promise<void> {
  await db.schema
    .createTable("exchange_rates")
    .addColumn("id", "integer", id)
    .addColumn("date", "text", (col) => col.notNull().unique())
    .addColumn("rate", "double precision", (col) => col.notNull())
    .execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.dropTable("exchange_rates").ifExists().execute();
}
