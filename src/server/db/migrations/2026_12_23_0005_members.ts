/**
 * Members managed from the app: temporary passwords, and the oldest account
 * becomes the admin (one with full access, if there is any).
 */

import type { AnyDb } from "./ddl";

export async function up(db: AnyDb): Promise<void> {
  await db.schema.alterTable("users").addColumn("temp_password_expires_at", "bigint").execute();
  const accounts: Array<{ id: number; role: string }> = await db
    .selectFrom("users")
    .select(["id", "role"])
    .orderBy("id")
    .execute();
  const oldest = accounts.find((account) => account.role === "editor") ?? accounts.at(0);
  if (oldest) await db.updateTable("users").set({ role: "admin" }).where("id", "=", oldest.id).execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.updateTable("users").set({ role: "editor" }).where("role", "=", "admin").execute();
  await db.schema.alterTable("users").dropColumn("temp_password_expires_at").execute();
}
