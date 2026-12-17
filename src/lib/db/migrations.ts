import { sql, type ColumnDefinitionBuilder, type Kysely } from "kysely";
import type { Migration } from "kysely/migration";

import type { DialectName } from "./config";

/**
 * Schema migrations, written once for both SQLite and PostgreSQL.
 *
 * Migrations are kept in code (not loaded from a folder) so they are bundled
 * with the app on Vercel. Add new migrations with a later, sortable key and
 * never edit one that has already run against a real database.
 */
export function buildMigrations(dialect: DialectName): Record<string, Migration> {
  const id = (col: ColumnDefinitionBuilder) =>
    dialect === "postgres"
      ? col.primaryKey().generatedByDefaultAsIdentity()
      : col.primaryKey().autoIncrement();
  const booleanType = dialect === "postgres" ? "boolean" : "integer";

  return {
    "2026_12_17_0001_initial_schema": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema
          .createTable("tables")
          .addColumn("id", "integer", id)
          .addColumn("name", "text")
          .addColumn("table_type", "text", (col) => col.notNull().defaultTo("guests_10"))
          .addColumn("capacity", "integer", (col) => col.notNull())
          .execute();
        await sql`CREATE UNIQUE INDEX uq_tables_single_parents ON tables (table_type) WHERE table_type = 'parents'`.execute(db);
        await sql`CREATE UNIQUE INDEX uq_tables_single_wedding_party ON tables (table_type) WHERE table_type = 'wedding_party'`.execute(db);

        await db.schema
          .createTable("guests")
          .addColumn("id", "integer", id)
          .addColumn("name", "text", (col) => col.notNull())
          .addColumn("guest_type", "text", (col) => col.notNull())
          .addColumn("guest_side", "text", (col) => col.notNull())
          .addColumn("phone", "text")
          .addColumn("partner_id", "integer", (col) => col.references("guests.id").onDelete("set null"))
          .addColumn("plus_one", booleanType, (col) => col.notNull().defaultTo(sql.raw(dialect === "postgres" ? "false" : "0")))
          .addColumn("rsvp_status", "text", (col) => col.notNull().defaultTo("pending"))
          .addColumn("table_id", "integer", (col) => col.references("tables.id").onDelete("set null"))
          .addColumn("menu_type", "text", (col) => col.notNull())
          .execute();
        await db.schema.createIndex("ix_guests_name").on("guests").column("name").execute();
        await db.schema.createIndex("ix_guests_rsvp_status").on("guests").column("rsvp_status").execute();
        await db.schema.createIndex("ix_guests_table_id").on("guests").column("table_id").execute();
        await db.schema.createIndex("ix_guests_partner_id").on("guests").column("partner_id").execute();
        await sql`CREATE UNIQUE INDEX uq_guests_single_bride ON guests (guest_type) WHERE guest_type = 'bride'`.execute(db);
        await sql`CREATE UNIQUE INDEX uq_guests_single_groom ON guests (guest_type) WHERE guest_type = 'groom'`.execute(db);

        await db.schema
          .createTable("venues")
          .addColumn("id", "integer", id)
          .addColumn("name", "text", (col) => col.notNull())
          .addColumn("address", "text")
          .addColumn("contact_email", "text")
          .addColumn("contact_phone", "text")
          .addColumn("contact_website", "text")
          .addColumn("capacity", "integer")
          .addColumn("price_menu_standard", "double precision")
          .addColumn("price_menu_vegetarian", "double precision")
          .addColumn("price_drinks", "double precision")
          .addColumn("drinks_price_mode", "text", (col) => col.notNull().defaultTo("fixed_per_person"))
          .execute();
        await db.schema.createIndex("ix_venues_name").on("venues").column("name").execute();

        await db.schema
          .createTable("attires")
          .addColumn("id", "integer", id)
          .addColumn("attire_type", "text", (col) => col.notNull())
          .addColumn("description", "text")
          .addColumn("price", "double precision")
          .execute();

        await db.schema
          .createTable("decorations")
          .addColumn("id", "integer", id)
          .addColumn("name", "text", (col) => col.notNull())
          .addColumn("description", "text")
          .addColumn("price", "double precision")
          .addColumn("quantity", "integer")
          .addColumn("decoration_type", "text", (col) => col.notNull())
          .execute();

        await db.schema
          .createTable("entertainments")
          .addColumn("id", "integer", id)
          .addColumn("type", "text", (col) => col.notNull())
          .addColumn("description", "text")
          .addColumn("price", "double precision")
          .execute();
        await db.schema.createIndex("ix_entertainments_type").on("entertainments").column("type").execute();

        await db.schema
          .createTable("photo_videos")
          .addColumn("id", "integer", id)
          .addColumn("type", "text", (col) => col.notNull())
          .addColumn("description", "text")
          .addColumn("contact_email", "text")
          .addColumn("contact_phone", "text")
          .addColumn("contact_website", "text")
          .addColumn("price", "double precision")
          .execute();
        await db.schema.createIndex("ix_photo_videos_type").on("photo_videos").column("type").execute();
      },

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        for (const table of ["guests", "tables", "venues", "attires", "decorations", "entertainments", "photo_videos"]) {
          await db.schema.dropTable(table).ifExists().execute();
        }
      },
    },
  };
}
