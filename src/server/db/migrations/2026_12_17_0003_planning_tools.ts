import type { AnyDb, Ddl } from "./ddl";

async function addPaidAndDue(db: AnyDb): Promise<void> {
  // SQLite adds one column per ALTER TABLE statement.
  for (const table of ["venues", "attires", "decorations", "entertainments", "photo_videos"]) {
    await db.schema.alterTable(table).addColumn("amount_paid", "double precision").execute();
    // ISO date (YYYY-MM-DD), compared as text.
    await db.schema.alterTable(table).addColumn("due_date", "text").execute();
  }
}

async function addGiftsAndRsvpLinks(db: AnyDb): Promise<void> {
  await db.schema.alterTable("guests").addColumn("gift_amount", "double precision").execute();
  // Random capability token for the guest's own RSVP page.
  await db.schema.alterTable("guests").addColumn("rsvp_token", "text").execute();
  await db.schema.alterTable("guests").addColumn("rsvp_responded_at", "bigint").execute();
  await db.schema.createIndex("uq_guests_rsvp_token").on("guests").column("rsvp_token").unique().execute();
}

async function createTasks(db: AnyDb, { id, booleanType, no }: Ddl): Promise<void> {
  await db.schema
    .createTable("tasks")
    .addColumn("id", "integer", id)
    .addColumn("title", "text", (col) => col.notNull())
    .addColumn("due_date", "text")
    .addColumn("done", booleanType, (col) => col.notNull().defaultTo(no))
    .addColumn("notes", "text")
    .execute();
  await db.schema.createIndex("ix_tasks_due_date").on("tasks").column("due_date").execute();
}

async function createHistory(db: AnyDb, { id }: Ddl): Promise<void> {
  await db.schema
    .createTable("audit_log")
    .addColumn("id", "integer", id)
    .addColumn("at", "bigint", (col) => col.notNull())
    // No foreign key: history outlives deleted accounts.
    .addColumn("user_id", "integer")
    .addColumn("actor", "text", (col) => col.notNull())
    .addColumn("action", "text", (col) => col.notNull())
    .addColumn("entity", "text", (col) => col.notNull())
    .addColumn("entity_id", "integer")
    .addColumn("summary", "text", (col) => col.notNull())
    // JSON arrays of { table, id, row } snapshots.
    .addColumn("before_rows", "text", (col) => col.notNull())
    .addColumn("after_rows", "text", (col) => col.notNull())
    .addColumn("undone_at", "bigint")
    .execute();
  await db.schema.createIndex("ix_audit_log_at").on("audit_log").column("at").execute();
}

async function createThrottle(db: AnyDb, { id }: Ddl): Promise<void> {
  await db.schema
    .createTable("throttle_events")
    .addColumn("id", "integer", id)
    .addColumn("kind", "text", (col) => col.notNull())
    .addColumn("key", "text", (col) => col.notNull())
    .addColumn("at", "bigint", (col) => col.notNull())
    .execute();
  await db.schema
    .createIndex("ix_throttle_events_lookup")
    .on("throttle_events")
    .columns(["kind", "key", "at"])
    .execute();
}

export async function up(db: AnyDb, ddl: Ddl): Promise<void> {
  await addPaidAndDue(db);
  await addGiftsAndRsvpLinks(db);
  await createTasks(db, ddl);
  await createHistory(db, ddl);
  await createThrottle(db, ddl);
}

export async function down(db: AnyDb): Promise<void> {
  await db.schema.dropTable("throttle_events").ifExists().execute();
  await db.schema.dropTable("audit_log").ifExists().execute();
  await db.schema.dropTable("tasks").ifExists().execute();
  await db.schema.dropIndex("uq_guests_rsvp_token").ifExists().execute();
  for (const column of ["rsvp_responded_at", "rsvp_token", "gift_amount"]) {
    await db.schema.alterTable("guests").dropColumn(column).execute();
  }
  for (const table of ["venues", "attires", "decorations", "entertainments", "photo_videos"]) {
    await db.schema.alterTable(table).dropColumn("due_date").execute();
    await db.schema.alterTable(table).dropColumn("amount_paid").execute();
  }
}
