/**
 * One account manages every wedding and every account: the admin there was
 * from the start. Without one, the first person to sign in becomes it.
 */

import { sql } from "kysely";

import { chooseMaster } from "../master";
import type { AnyDb } from "./ddl";

export async function up(db: AnyDb): Promise<void> {
  await db.schema
    .alterTable("users")
    .addColumn("master", "integer", (col) => col.notNull().defaultTo(0))
    .execute();
  await sql`CREATE UNIQUE INDEX uq_users_single_master ON users (master) WHERE master = 1`.execute(db);
  await chooseMaster(db);
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.dropIndex("uq_users_single_master").execute();
  await db.schema.alterTable("users").dropColumn("master").execute();
}
