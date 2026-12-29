/**
 * Every payment gets a row of its own, with its day, currency and that
 * day's EUR rate, and every item says which currency it is paid in. What
 * was "paid so far" becomes one RON payment made today; its rate is
 * filled in on the first read (see services/payments.ts), so a migration
 * never waits for BNR. The old amount_paid columns stay as they were:
 * nothing reads them, but going back to the release before loses nothing.
 */

import { todayInRomania } from "@/shared/domain/dates";
import { PAID_TABLES } from "@/shared/domain/enums";

import type { AnyDb, Ddl } from "./ddl";

export async function up(db: AnyDb, { id }: Ddl): Promise<void> {
  await db.schema
    .createTable("payments")
    .addColumn("id", "integer", id)
    .addColumn("item_table", "text", (col) => col.notNull())
    .addColumn("item_id", "integer", (col) => col.notNull())
    .addColumn("paid_on", "text", (col) => col.notNull())
    .addColumn("amount", "double precision", (col) => col.notNull())
    .addColumn("currency", "text", (col) => col.notNull())
    .addColumn("rate", "double precision")
    .addColumn("note", "text")
    .execute();
  await db.schema.createIndex("ix_payments_item").on("payments").columns(["item_table", "item_id"]).execute();
  const paid_on = todayInRomania();
  for (const table of PAID_TABLES) {
    await db.schema
      .alterTable(table)
      .addColumn("currency", "text", (col) => col.notNull().defaultTo("RON"))
      .execute();
    const paid = await db
      .selectFrom(table)
      .select(["id", "amount_paid"])
      .where("amount_paid", ">", 0)
      .orderBy("id")
      .execute();
    for (const row of paid) {
      await db
        .insertInto("payments")
        .values({
          item_table: table,
          item_id: row.id,
          paid_on,
          amount: Number(row.amount_paid),
          currency: "RON",
          rate: null,
          note: null,
        })
        .execute();
    }
  }
}

export async function down(db: AnyDb): Promise<void> {
  for (const table of PAID_TABLES) await db.schema.alterTable(table).dropColumn("currency").execute();
  await db.schema.dropTable("payments").execute();
}
