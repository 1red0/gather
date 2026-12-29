import type { AnyDb, Ddl } from "./ddl";

// Timestamps are epoch milliseconds in BIGINT columns (read with Number()).
export async function up(db: AnyDb, { id }: Ddl): Promise<void> {
  await db.schema
    .createTable("users")
    .addColumn("id", "integer", id)
    .addColumn("username", "text", (col) => col.notNull().unique())
    .addColumn("password_hash", "text", (col) => col.notNull())
    .addColumn("failed_logins", "integer", (col) => col.notNull().defaultTo(0))
    .addColumn("locked_until", "bigint")
    .addColumn("created_at", "bigint", (col) => col.notNull())
    .addColumn("last_login_at", "bigint")
    .execute();

  await db.schema
    .createTable("sessions")
    // SHA-256 of the cookie token; the token itself is never stored.
    .addColumn("id", "text", (col) => col.primaryKey())
    .addColumn("user_id", "integer", (col) => col.notNull().references("users.id").onDelete("cascade"))
    .addColumn("created_at", "bigint", (col) => col.notNull())
    .addColumn("expires_at", "bigint", (col) => col.notNull())
    .execute();
  await db.schema.createIndex("ix_sessions_user_id").on("sessions").column("user_id").execute();
  await db.schema.createIndex("ix_sessions_expires_at").on("sessions").column("expires_at").execute();
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.dropTable("sessions").ifExists().execute();
  await db.schema.dropTable("users").ifExists().execute();
}
