/**
 * Churches and City Halls list their fees one by one (a JSON list of
 * { name, amount }) instead of one flat fee; an existing fee becomes the
 * first entry. Costs outside the vendor categories get their own table.
 */

import type { AnyDb, Ddl } from "./ddl";

export async function up(db: AnyDb, { id }: Ddl): Promise<void> {
  await db.schema.alterTable("venues").addColumn("fees", "text").execute();
  const priced = await db.selectFrom("venues").select(["id", "price"]).where("price", "is not", null).execute();
  for (const row of priced) {
    const fees = JSON.stringify([{ name: "Taxă", amount: Number(row.price) }]);
    await db.updateTable("venues").set({ fees }).where("id", "=", row.id).execute();
  }
  await db.schema.alterTable("venues").dropColumn("price").execute();

  await db.schema
    .createTable("other_expenses")
    .addColumn("id", "integer", id)
    .addColumn("name", "text", (col) => col.notNull())
    .addColumn("description", "text")
    .addColumn("price", "double precision")
    .addColumn("amount_paid", "double precision")
    .addColumn("due_date", "text")
    .addColumn("notes", "text")
    .execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.dropTable("other_expenses").execute();
  await db.schema.alterTable("venues").addColumn("price", "double precision").execute();
  const rows = await db.selectFrom("venues").select(["id", "fees"]).where("fees", "is not", null).execute();
  for (const row of rows) {
    const fees = JSON.parse(String(row.fees)) as Array<{ amount: number | string }>;
    const price = fees.reduce((sum, fee) => sum + Number(fee.amount), 0);
    await db.updateTable("venues").set({ price }).where("id", "=", row.id).execute();
  }
  await db.schema.alterTable("venues").dropColumn("fees").execute();
}
