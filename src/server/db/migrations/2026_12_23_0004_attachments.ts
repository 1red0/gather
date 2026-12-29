/**
 * Receipts and photos of expenses (services/attachments.ts), and who may
 * see them. The first full account is the couple's own: it gets them,
 * everyone else needs `pnpm user:receipts`.
 */

import type { AnyDb, Ddl } from "./ddl";

export async function up(db: AnyDb, { id }: Ddl): Promise<void> {
  await db.schema
    .createTable("attachments")
    .addColumn("id", "integer", id)
    .addColumn("item_table", "text", (col) => col.notNull())
    .addColumn("item_id", "integer", (col) => col.notNull())
    .addColumn("payment_id", "integer")
    .addColumn("storage_key", "text", (col) => col.notNull().unique())
    .addColumn("file_name", "text", (col) => col.notNull())
    .addColumn("content_type", "text", (col) => col.notNull())
    .addColumn("size", "integer", (col) => col.notNull())
    .addColumn("uploaded_by", "integer")
    .addColumn("created_at", "bigint", (col) => col.notNull())
    .addColumn("removed_at", "bigint")
    .execute();
  await db.schema.createIndex("ix_attachments_item").on("attachments").columns(["item_table", "item_id"]).execute();
  await db.schema
    .alterTable("users")
    .addColumn("receipts", "text", (col) => col.notNull().defaultTo("none"))
    .execute();
  const owner = await db.selectFrom("users").select("id").where("role", "=", "editor").orderBy("id").executeTakeFirst();
  if (owner) await db.updateTable("users").set({ receipts: "manage" }).where("id", "=", owner.id).execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable("users").dropColumn("receipts").execute();
  await db.schema.dropTable("attachments").ifExists().execute();
}
