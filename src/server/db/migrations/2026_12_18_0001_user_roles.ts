/**
 * View-only accounts (the godparents'): role "viewer" sees everything
 * but can't change anything. Existing accounts stay editors.
 */

import type { AnyDb } from "./ddl";

export async function up(db: AnyDb): Promise<void> {
  await db.schema
    .alterTable("users")
    .addColumn("role", "text", (col) => col.notNull().defaultTo("editor"))
    .execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.alterTable("users").dropColumn("role").execute();
}
