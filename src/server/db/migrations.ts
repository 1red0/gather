import { sql, type ColumnDefinitionBuilder, type Kysely } from "kysely";
import type { Migration } from "kysely/migration";

import { todayInRomania } from "@/shared/domain/dates";
import { PAID_TABLES } from "@/shared/domain/enums";

import type { DialectName } from "./config";
import { FIRST_EVENT_ID, createFirstEvent } from "./first-event";
import { forgetGoneGuests } from "./forget-guests";
import { chooseMaster } from "./master";

/** Tables that got a private notes column (tasks had one from the start). */
const NOTE_TABLES = ["guests", "tables", "venues", "attires", "decorations", "entertainments", "photo_videos"] as const;

/**
 * Schema migrations, written once for both SQLite and PostgreSQL.
 *
 * Migrations are kept in code (not loaded from a folder) so they are bundled
 * with the app on Vercel. Add new migrations with a later, sortable key and
 * never edit one that has already run against a real database.
 */
export function buildMigrations(dialect: DialectName): Record<string, Migration> {
  const id = (col: ColumnDefinitionBuilder) =>
    dialect === "postgres" ? col.primaryKey().generatedByDefaultAsIdentity() : col.primaryKey().autoIncrement();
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
        await sql`CREATE UNIQUE INDEX uq_tables_single_parents ON tables (table_type) WHERE table_type = 'parents'`.execute(
          db,
        );
        await sql`CREATE UNIQUE INDEX uq_tables_single_wedding_party ON tables (table_type) WHERE table_type = 'wedding_party'`.execute(
          db,
        );

        await db.schema
          .createTable("guests")
          .addColumn("id", "integer", id)
          .addColumn("name", "text", (col) => col.notNull())
          .addColumn("guest_type", "text", (col) => col.notNull())
          .addColumn("guest_side", "text", (col) => col.notNull())
          .addColumn("phone", "text")
          .addColumn("partner_id", "integer", (col) => col.references("guests.id").onDelete("set null"))
          .addColumn("plus_one", booleanType, (col) =>
            col.notNull().defaultTo(sql.raw(dialect === "postgres" ? "false" : "0")),
          )
          .addColumn("rsvp_status", "text", (col) => col.notNull().defaultTo("pending"))
          .addColumn("table_id", "integer", (col) => col.references("tables.id").onDelete("set null"))
          .addColumn("menu_type", "text", (col) => col.notNull())
          .execute();
        await db.schema.createIndex("ix_guests_name").on("guests").column("name").execute();
        await db.schema.createIndex("ix_guests_rsvp_status").on("guests").column("rsvp_status").execute();
        await db.schema.createIndex("ix_guests_table_id").on("guests").column("table_id").execute();
        await db.schema.createIndex("ix_guests_partner_id").on("guests").column("partner_id").execute();
        await sql`CREATE UNIQUE INDEX uq_guests_single_bride ON guests (guest_type) WHERE guest_type = 'bride'`.execute(
          db,
        );
        await sql`CREATE UNIQUE INDEX uq_guests_single_groom ON guests (guest_type) WHERE guest_type = 'groom'`.execute(
          db,
        );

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
        for (const table of [
          "guests",
          "tables",
          "venues",
          "attires",
          "decorations",
          "entertainments",
          "photo_videos",
        ]) {
          await db.schema.dropTable(table).ifExists().execute();
        }
      },
    },

    "2026_12_17_0002_users_and_sessions": {
      // Timestamps are epoch milliseconds in BIGINT columns (read with Number()).
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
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
      },

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.schema.dropTable("sessions").ifExists().execute();
        await db.schema.dropTable("users").ifExists().execute();
      },
    },

    "2026_12_17_0003_planning_tools": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        // SQLite adds one column per ALTER TABLE statement.
        for (const table of ["venues", "attires", "decorations", "entertainments", "photo_videos"]) {
          await db.schema.alterTable(table).addColumn("amount_paid", "double precision").execute();
          // ISO date (YYYY-MM-DD), compared as text.
          await db.schema.alterTable(table).addColumn("due_date", "text").execute();
        }

        await db.schema.alterTable("guests").addColumn("gift_amount", "double precision").execute();
        // Random capability token for the guest's own RSVP page.
        await db.schema.alterTable("guests").addColumn("rsvp_token", "text").execute();
        await db.schema.alterTable("guests").addColumn("rsvp_responded_at", "bigint").execute();
        await db.schema.createIndex("uq_guests_rsvp_token").on("guests").column("rsvp_token").unique().execute();

        await db.schema
          .createTable("tasks")
          .addColumn("id", "integer", id)
          .addColumn("title", "text", (col) => col.notNull())
          .addColumn("due_date", "text")
          .addColumn("done", booleanType, (col) =>
            col.notNull().defaultTo(sql.raw(dialect === "postgres" ? "false" : "0")),
          )
          .addColumn("notes", "text")
          .execute();
        await db.schema.createIndex("ix_tasks_due_date").on("tasks").column("due_date").execute();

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
      },

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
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
      },
    },

    // When and where the wedding is: shown on every RSVP link.
    "2026_12_17_0004_event_details": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema
          .createTable("event_details")
          .addColumn("id", "integer", id)
          .addColumn("event_date", "text")
          .addColumn("event_time", "text")
          .addColumn("location_name", "text")
          .addColumn("location_address", "text")
          .addColumn("location_url", "text")
          .execute();
      },

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.schema.dropTable("event_details").ifExists().execute();
      },
    },

    // The event's location is one of the venues; venues get a map link.
    "2026_12_17_0005_event_venue": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema.alterTable("venues").addColumn("map_url", "text").execute();
        await db.schema
          .alterTable("event_details")
          .addColumn("venue_id", "integer", (col) => col.references("venues.id").onDelete("set null"))
          .execute();
        for (const column of ["location_name", "location_address", "location_url"]) {
          await db.schema.alterTable("event_details").dropColumn(column).execute();
        }
      },

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        for (const column of ["location_name", "location_address", "location_url"]) {
          await db.schema.alterTable("event_details").addColumn(column, "text").execute();
        }
        await db.schema.alterTable("event_details").dropColumn("venue_id").execute();
        await db.schema.alterTable("venues").dropColumn("map_url").execute();
      },
    },

    // Venues get a type (restaurant, church, City Hall); the event gets a
    // church and a City Hall ceremony, and guests say which ones they attend.
    "2026_12_17_0006_ceremonies": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        const no = sql.raw(dialect === "postgres" ? "false" : "0");
        await db.schema
          .alterTable("venues")
          .addColumn("venue_type", "text", (col) => col.notNull().defaultTo("restaurant"))
          .execute();
        for (const ceremony of ["church", "city_hall"]) {
          await db.schema
            .alterTable("event_details")
            .addColumn(`${ceremony}_venue_id`, "integer", (col) => col.references("venues.id").onDelete("set null"))
            .execute();
          await db.schema.alterTable("event_details").addColumn(`${ceremony}_date`, "text").execute();
          await db.schema.alterTable("event_details").addColumn(`${ceremony}_time`, "text").execute();
          await db.schema
            .alterTable("guests")
            .addColumn(`attends_${ceremony}`, booleanType, (col) => col.notNull().defaultTo(no))
            .execute();
        }
        // The couple and the godparents are at both ceremonies.
        const yes = sql.raw(dialect === "postgres" ? "true" : "1");
        await sql`UPDATE guests SET attends_church = ${yes}, attends_city_hall = ${yes} WHERE guest_type IN ('bride', 'groom', 'godparent')`.execute(
          db,
        );
      },

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        for (const ceremony of ["church", "city_hall"]) {
          await db.schema.alterTable("guests").dropColumn(`attends_${ceremony}`).execute();
          for (const column of ["time", "date", "venue_id"]) {
            await db.schema.alterTable("event_details").dropColumn(`${ceremony}_${column}`).execute();
          }
        }
        await db.schema.alterTable("venues").dropColumn("venue_type").execute();
      },
    },

    // A plus-one now always follows their guest to the ceremonies: pairs
    // ticked differently are ticked for whatever either one was ticked for.
    // Guests answer for each ceremony on their own (yes / no, empty = no answer).
    "2026_12_17_0007_ceremony_pairs_and_answers": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema.alterTable("guests").addColumn("church_answer", "text").execute();
        await db.schema.alterTable("guests").addColumn("city_hall_answer", "text").execute();
        const yes = sql.raw(dialect === "postgres" ? "true" : "1");
        for (const column of ["attends_church", "attends_city_hall"]) {
          const col = sql.ref(column);
          await sql`UPDATE guests SET ${col} = ${yes} WHERE ${col} <> ${yes} AND (
            EXISTS (SELECT 1 FROM guests AS other WHERE other.partner_id = guests.id AND other.${col} = ${yes})
            OR EXISTS (SELECT 1 FROM guests AS other WHERE other.id = guests.partner_id AND other.${col} = ${yes})
          )`.execute(db);
        }
      },

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        // The ticks stay; only the answers go.
        await db.schema.alterTable("guests").dropColumn("city_hall_answer").execute();
        await db.schema.alterTable("guests").dropColumn("church_answer").execute();
      },
    },

    // Godparents, like the couple, always attend both ceremonies.
    "2026_12_17_0008_godparents_at_ceremonies": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        const yes = sql.raw(dialect === "postgres" ? "true" : "1");
        await sql`UPDATE guests SET attends_church = ${yes}, attends_city_hall = ${yes} WHERE guest_type IN ('bride', 'groom', 'godparent')`.execute(
          db,
        );
      },

      async down() {
        // Nothing to undo: the ticks stay.
      },
    },

    // The budget adds every venue: churches and City Halls get a flat fee.
    "2026_12_17_0009_venue_fee": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema.alterTable("venues").addColumn("price", "double precision").execute();
      },

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.schema.alterTable("venues").dropColumn("price").execute();
      },
    },

    // Guests may be allowed to bring children (who take seats but are not on
    // the list) or a plus-one they name themselves on their RSVP link.
    "2026_12_17_0010_children_and_rsvp_plus_ones": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        const no = sql.raw(dialect === "postgres" ? "false" : "0");
        for (const column of ["children_allowed", "plus_one_allowed", "added_by_rsvp"]) {
          await db.schema
            .alterTable("guests")
            .addColumn(column, booleanType, (col) => col.notNull().defaultTo(no))
            .execute();
        }
        await db.schema
          .alterTable("guests")
          .addColumn("children_count", "integer", (col) => col.notNull().defaultTo(0))
          .execute();
        await db.schema.alterTable("venues").addColumn("price_menu_child", "double precision").execute();
      },

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.schema.alterTable("venues").dropColumn("price_menu_child").execute();
        for (const column of ["children_count", "added_by_rsvp", "plus_one_allowed", "children_allowed"]) {
          await db.schema.alterTable("guests").dropColumn(column).execute();
        }
      },
    },

    // A pair gives one gift, recorded on the guest who brings the plus-one:
    // a plus-one's amount is added to that guest's (the total stays the same).
    "2026_12_17_0011_one_gift_per_pair": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        const pairs = await sql<{
          holder: number;
          plus_one: number;
          holder_gift: number | null;
          plus_one_gift: number;
        }>`
          SELECT g.id AS holder, p.id AS plus_one, g.gift_amount AS holder_gift, p.gift_amount AS plus_one_gift
          FROM guests g JOIN guests p ON p.id = g.partner_id
          WHERE p.partner_id IS NULL AND p.gift_amount IS NOT NULL AND g.guest_type NOT IN ('bride', 'groom')`.execute(
          db,
        );
        for (const pair of pairs.rows) {
          const total = Number(pair.holder_gift ?? 0) + Number(pair.plus_one_gift);
          await db.updateTable("guests").set({ gift_amount: total }).where("id", "=", pair.holder).execute();
          await db.updateTable("guests").set({ gift_amount: null }).where("id", "=", pair.plus_one).execute();
        }
      },

      async down() {
        // Nothing to undo: the amounts can't be split again.
      },
    },

    // Private notes for the couple on guests, tables, venues and vendors
    // (tasks already have them). Never shown on RSVP links.
    "2026_12_17_0012_private_notes": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        for (const table of NOTE_TABLES) {
          await db.schema.alterTable(table).addColumn("notes", "text").execute();
        }
      },

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        for (const table of NOTE_TABLES) {
          await db.schema.alterTable(table).dropColumn("notes").execute();
        }
      },
    },

    // Each child gets a menu: the children's menu, standard or vegetarian
    // (a JSON list, one entry per child). Children counted so far get the children's menu.
    "2026_12_17_0013_children_menus": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema.alterTable("guests").addColumn("children_menus", "text").execute();
        const rows = await db
          .selectFrom("guests")
          .select(["id", "children_count"])
          .where("children_count", ">", 0)
          .execute();
        for (const row of rows) {
          const menus = JSON.stringify(Array.from({ length: Number(row.children_count) }, () => "child"));
          await db.updateTable("guests").set({ children_menus: menus }).where("id", "=", row.id).execute();
        }
      },

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.schema.alterTable("guests").dropColumn("children_menus").execute();
      },
    },

    // Churches and City Halls list their fees one by one (a JSON list of
    // { name, amount }) instead of one flat fee; an existing fee becomes the
    // first entry. Costs outside the vendor categories get their own table.
    "2026_12_17_0014_venue_fees_and_other_expenses": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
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
      },

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.schema.dropTable("other_expenses").execute();
        await db.schema.alterTable("venues").addColumn("price", "double precision").execute();
        const rows = await db.selectFrom("venues").select(["id", "fees"]).where("fees", "is not", null).execute();
        for (const row of rows) {
          const fees = JSON.parse(String(row.fees)) as Array<{ amount: number }>;
          const price = fees.reduce((sum, fee) => sum + Number(fee.amount), 0);
          await db.updateTable("venues").set({ price }).where("id", "=", row.id).execute();
        }
        await db.schema.alterTable("venues").dropColumn("fees").execute();
      },
    },

    // Guests can leave the couple a message with their RSVP answer (kept on
    // the guest who holds the link).
    "2026_12_17_0015_rsvp_message": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema.alterTable("guests").addColumn("rsvp_message", "text").execute();
      },

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.schema.alterTable("guests").dropColumn("rsvp_message").execute();
      },
    },

    // View-only accounts (the godparents'): role "viewer" sees everything
    // but can't change anything. Existing accounts stay editors.
    "2026_12_18_0001_user_roles": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema
          .alterTable("users")
          .addColumn("role", "text", (col) => col.notNull().defaultTo("editor"))
          .execute();
      },

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.schema.alterTable("users").dropColumn("role").execute();
      },
    },

    // A price for children's vegetarian menus; empty, they cost the vegetarian menu.
    "2026_12_18_0002_child_vegetarian_menu_price": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema.alterTable("venues").addColumn("price_menu_child_vegetarian", "double precision").execute();
      },

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.schema.alterTable("venues").dropColumn("price_menu_child_vegetarian").execute();
      },
    },

    // Children only get children's menus now (standard or vegetarian): a child
    // who had the adults' standard menu gets the children's standard menu.
    // Nothing to undo: which children had the adults' menu isn't kept.
    "2026_12_18_0003_children_menus_only": { up: onlyChildrenMenus, down: async () => {} },

    // Vendor teams (band, photographers) eat at the restaurant: their menus
    // and an optional vendor menu price. Other expenses get a category.
    // It first shipped (on a preview build, which shares the database) as
    // 0003_vendor_…, then was renamed 0004_… when another 0003 landed. Both
    // names stay, and both only add what is missing, so a database that ran
    // either one (or both) ends up the same.
    "2026_12_18_0003_vendor_team_menus_and_expense_categories": { up: addVendorTeamMenus, down: dropVendorTeamMenus },
    "2026_12_18_0004_vendor_team_menus_and_expense_categories": { up: addVendorTeamMenus, down: async () => {} },

    // Attire gets a category (dress, suit, shoes…). Existing items are
    // sorted in by the words in their description; the rest are "other".
    "2026_12_18_0005_attire_categories": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema
          .alterTable("attires")
          .addColumn("attire_category", "text", (col) => col.notNull().defaultTo("other"))
          .execute();
        for (const [category, words] of ATTIRE_CATEGORY_WORDS) {
          await db
            .updateTable("attires")
            .set({ attire_category: category })
            .where("attire_category", "=", "other")
            .where((eb) => eb.or(words.map((word) => eb(eb.fn("lower", ["description"]), "like", `%${word}%`))))
            .execute();
        }
      },

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.schema.alterTable("attires").dropColumn("attire_category").execute();
      },
    },

    // Decor gets more categories (candles, linens, arches, signs) and its name
    // becomes optional. Existing "other" items are sorted in by the words in
    // their name or description; undoing puts the new categories back to "other".
    // Guest tables are no longer 8 or 10 seats: there is one "guests" type and
    // each table has 2 to 15 seats. Seats already set stay as they are. The
    // change history is rewritten too, so Undo never restores an old type.
    "2026_12_19_0001_one_guest_table_type": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db
          .updateTable("tables")
          .set({ table_type: "guests" })
          .where("table_type", "in", ["guests_8", "guests_10"])
          .execute();
        await renameInHistory(db, ['"table_type":"guests_8"', '"table_type":"guests_10"'], '"table_type":"guests"');
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db
          .updateTable("tables")
          .set({ table_type: "guests_8" })
          .where("table_type", "=", "guests")
          .where("capacity", "<=", 8)
          .execute();
        await db.updateTable("tables").set({ table_type: "guests_10" }).where("table_type", "=", "guests").execute();
        await renameInHistory(db, ['"table_type":"guests"'], '"table_type":"guests_10"');
      },
    },

    // The couple and godparents lost their seats when the wedding party table
    // was deleted, and a new one didn't seat them. Seat them there now.
    "2026_12_19_0002_seat_wedding_party": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        const table = await db
          .selectFrom("tables")
          .select("id")
          .where("table_type", "=", "wedding_party")
          .executeTakeFirst();
        if (!table) return;
        await db
          .updateTable("guests")
          .set({ table_id: table.id })
          .where("guest_type", "in", ["bride", "groom", "godparent"])
          .where("table_id", "is", null)
          .execute();
      },
      down: async () => {},
    },

    "2026_12_18_0006_decor_categories": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        for (const [category, words] of DECOR_CATEGORY_WORDS) {
          await db
            .updateTable("decorations")
            .set({ decoration_type: category })
            .where("decoration_type", "=", "other")
            .where((eb) =>
              eb.or(
                words.flatMap((word) => [
                  eb(eb.fn("lower", ["name"]), "like", `%${word}%`),
                  eb(eb.fn("lower", ["description"]), "like", `%${word}%`),
                ]),
              ),
            )
            .execute();
        }
      },

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db
          .updateTable("decorations")
          .set({ decoration_type: "other" })
          .where(
            "decoration_type",
            "in",
            DECOR_CATEGORY_WORDS.map(([category]) => category),
          )
          .execute();
      },
    },

    // The room plan: where each table stands in the room (metres from the
    // room's top-left corner, to the table's centre), how it is turned and
    // whether it is round or long. The room's size and the things in it
    // (dance floor, stage, bar…) get their own tables.
    "2026_12_19_0003_room_plan": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema.alterTable("tables").addColumn("plan_x", "double precision").execute();
        await db.schema.alterTable("tables").addColumn("plan_y", "double precision").execute();
        await db.schema.alterTable("tables").addColumn("plan_rotation", "integer").execute();
        await db.schema.alterTable("tables").addColumn("plan_shape", "text").execute();

        await db.schema
          .createTable("room_plan")
          .addColumn("id", "integer", id)
          .addColumn("width", "double precision", (col) => col.notNull())
          .addColumn("length", "double precision", (col) => col.notNull())
          .execute();

        await db.schema
          .createTable("room_features")
          .addColumn("id", "integer", id)
          .addColumn("kind", "text", (col) => col.notNull())
          .addColumn("label", "text")
          .addColumn("x", "double precision", (col) => col.notNull())
          .addColumn("y", "double precision", (col) => col.notNull())
          .addColumn("width", "double precision", (col) => col.notNull())
          .addColumn("length", "double precision", (col) => col.notNull())
          .addColumn("rotation", "integer", (col) => col.notNull().defaultTo(0))
          .execute();
      },

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.schema.dropTable("room_features").ifExists().execute();
        await db.schema.dropTable("room_plan").ifExists().execute();
        for (const column of ["plan_shape", "plan_rotation", "plan_y", "plan_x"]) {
          await db.schema.alterTable("tables").dropColumn(column).execute();
        }
      },
    },

    // Tables get a number of their own instead of showing their id: the
    // wedding party table is 1, the others follow in list order (parents,
    // then guest tables as added). The couple can change them later.
    "2026_12_19_0004_table_numbers": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema.alterTable("tables").addColumn("table_number", "integer").execute();
        const tables = await db.selectFrom("tables").select(["id", "table_type"]).orderBy("id").execute();
        const rank = (type: string) => (type === "wedding_party" ? 0 : type === "parents" ? 1 : 2);
        tables.sort((a, b) => rank(a.table_type) - rank(b.table_type) || a.id - b.id);
        let next = 2;
        for (const table of tables) {
          const number = table.table_type === "wedding_party" ? 1 : next++;
          await db.updateTable("tables").set({ table_number: number }).where("id", "=", table.id).execute();
        }
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.schema.alterTable("tables").dropColumn("table_number").execute();
      },
    },

    // A guest who answers apart from their pair on an RSVP link (one comes,
    // the other doesn't) is unlinked but stays on that link: rsvp_group_id
    // holds the id of the guest who holds the link (never the token itself,
    // which stays out of the change history).
    "2026_12_19_0005_guest_rsvp_group_id": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema.alterTable("guests").addColumn("rsvp_group_id", "integer").execute();
        await db.schema.createIndex("ix_guests_rsvp_group_id").on("guests").column("rsvp_group_id").execute();
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.schema.dropIndex("ix_guests_rsvp_group_id").execute();
        await db.schema.alterTable("guests").dropColumn("rsvp_group_id").execute();
      },
    },

    // The wedding's colours: which palette the app, the RSVP pages and the
    // PDFs use. Green is how the app has looked so far.
    "2026_12_23_0001_event_palette": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema
          .alterTable("event_details")
          .addColumn("palette", "text", (col) => col.notNull().defaultTo("green"))
          .execute();
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.schema.alterTable("event_details").dropColumn("palette").execute();
      },
    },

    // The BNR rate of each banking day (src/features/expenses/server/exchange-rates.ts).
    "2026_12_23_0003_exchange_rates": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema
          .createTable("exchange_rates")
          .addColumn("id", "integer", id)
          .addColumn("date", "text", (col) => col.notNull().unique())
          .addColumn("rate", "double precision", (col) => col.notNull())
          .execute();
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.schema.dropTable("exchange_rates").ifExists().execute();
      },
    },

    // Every payment gets a row of its own, with its day, currency and that
    // day's EUR rate, and every item says which currency it is paid in. What
    // was "paid so far" becomes one RON payment made today; its rate is
    // filled in on the first read (see services/payments.ts), so a migration
    // never waits for BNR. The old amount_paid columns stay as they were:
    // nothing reads them, but going back to the release before loses nothing.
    "2026_12_23_0002_payments": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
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
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        for (const table of PAID_TABLES) await db.schema.alterTable(table).dropColumn("currency").execute();
        await db.schema.dropTable("payments").execute();
      },
    },

    // Receipts and photos of expenses (services/attachments.ts), and who may
    // see them. The first full account is the couple's own: it gets them,
    // everyone else needs `pnpm user:receipts`.
    "2026_12_23_0004_attachments": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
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
        await db.schema
          .createIndex("ix_attachments_item")
          .on("attachments")
          .columns(["item_table", "item_id"])
          .execute();
        await db.schema
          .alterTable("users")
          .addColumn("receipts", "text", (col) => col.notNull().defaultTo("none"))
          .execute();
        const owner = await db
          .selectFrom("users")
          .select("id")
          .where("role", "=", "editor")
          .orderBy("id")
          .executeTakeFirst();
        if (owner) await db.updateTable("users").set({ receipts: "manage" }).where("id", "=", owner.id).execute();
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.schema.alterTable("users").dropColumn("receipts").execute();
        await db.schema.dropTable("attachments").ifExists().execute();
      },
    },

    // Members managed from the app: temporary passwords, and the oldest account
    // becomes the admin (one with full access, if there is any).
    "2026_12_23_0005_members": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema.alterTable("users").addColumn("temp_password_expires_at", "bigint").execute();
        const accounts = await db.selectFrom("users").select(["id", "role"]).orderBy("id").execute();
        const oldest = accounts.find((account) => account.role === "editor") ?? accounts[0];
        if (oldest) await db.updateTable("users").set({ role: "admin" }).where("id", "=", oldest.id).execute();
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.updateTable("users").set({ role: "editor" }).where("role", "=", "admin").execute();
        await db.schema.alterTable("users").dropColumn("temp_password_expires_at").execute();
      },
    },

    // The day whose BNR rate an item is converted at, and that rate; both
    // empty for today's rate, which is how every item starts. The same for
    // what is left to pay on it; empty there means the item's own rate.
    "2026_12_23_0006_item_rate_day": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        for (const table of PAID_TABLES) {
          for (const [day, rate] of ITEM_RATE_COLUMNS) {
            await db.schema.alterTable(table).addColumn(day, "text").execute();
            await db.schema.alterTable(table).addColumn(rate, "double precision").execute();
          }
        }
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        for (const table of PAID_TABLES) {
          for (const column of ITEM_RATE_COLUMNS.flat()) await db.schema.alterTable(table).dropColumn(column).execute();
        }
      },
    },

    // What the drinks cost in the end, all together, for a restaurant whose
    // drinks price per person was only an estimate; empty until it is known.
    "2026_12_24_0001_drinks_final_price": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema.alterTable("venues").addColumn("price_drinks_total", "double precision").execute();
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.schema.alterTable("venues").dropColumn("price_drinks_total").execute();
      },
    },

    // Several weddings in one database: each has members with a role of their
    // own, and every planning row says which wedding it belongs to. All there
    // is so far goes to the first one. The columns default to it, so the
    // release before this one keeps working on the same database (while the
    // new one is deployed, or if it has to come back); this release always
    // gives the wedding itself (event-scope.ts).
    "2026_12_26_0001_events": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema
          .createTable("events")
          .addColumn("id", "integer", id)
          .addColumn("name", "text", (col) => col.notNull())
          .addColumn("created_by", "integer", (col) => col.references("users.id").onDelete("set null"))
          .addColumn("created_at", "bigint", (col) => col.notNull())
          .execute();
        await db.schema
          .createTable("event_members")
          .addColumn("id", "integer", id)
          .addColumn("event_id", "integer", (col) => col.notNull().references("events.id").onDelete("cascade"))
          .addColumn("user_id", "integer", (col) => col.notNull().references("users.id").onDelete("cascade"))
          .addColumn("role", "text", (col) => col.notNull())
          .addColumn("receipts", "text", (col) => col.notNull().defaultTo("none"))
          .addColumn("created_at", "bigint", (col) => col.notNull())
          .execute();
        await db.schema
          .createIndex("uq_event_members")
          .on("event_members")
          .columns(["user_id", "event_id"])
          .unique()
          .execute();
        await db.schema.createIndex("ix_event_members_event_id").on("event_members").column("event_id").execute();
        await createFirstEvent(db);
        if (dialect === "postgres") {
          await sql`SELECT setval(pg_get_serial_sequence('events', 'id'), ${sql.lit(FIRST_EVENT_ID)})`.execute(db);
        }
        await db.schema
          .alterTable("sessions")
          .addColumn("event_id", "integer", (col) => col.references("events.id").onDelete("set null"))
          .execute();

        for (const table of TABLES_OF_AN_EVENT) {
          await db.schema
            .alterTable(table)
            .addColumn("event_id", "integer", (col) => {
              const filled = col.notNull().defaultTo(FIRST_EVENT_ID);
              // SQLite can't add a column that has both a reference and a default.
              return dialect === "postgres" ? filled.references("events.id") : filled;
            })
            .execute();
          await db.schema.createIndex(`ix_${table}_event_id`).on(table).column("event_id").execute();
        }
        // One couple, wedding party table and parents' table per wedding.
        for (const [index, table, column, value] of ONE_PER_EVENT) {
          await db.schema.dropIndex(index).execute();
          await sql`CREATE UNIQUE INDEX ${sql.ref(index)} ON ${sql.table(table)} (event_id) WHERE ${sql.ref(column)} = ${sql.lit(value)}`.execute(
            db,
          );
        }
      },

      // Only while there is one wedding: the old indexes don't take two brides.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        for (const [index, table, column, value] of ONE_PER_EVENT) {
          await db.schema.dropIndex(index).execute();
          await sql`CREATE UNIQUE INDEX ${sql.ref(index)} ON ${sql.table(table)} (${sql.ref(column)}) WHERE ${sql.ref(column)} = ${sql.lit(value)}`.execute(
            db,
          );
        }
        for (const table of TABLES_OF_AN_EVENT) {
          await db.schema.dropIndex(`ix_${table}_event_id`).execute();
          await db.schema.alterTable(table).dropColumn("event_id").execute();
        }
        await db.schema.alterTable("sessions").dropColumn("event_id").execute();
        await db.schema.dropTable("event_members").execute();
        await db.schema.dropTable("events").execute();
      },
    },

    // Accounts people make themselves; those there were came from an admin.
    "2026_12_26_0002_sign_up": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema
          .alterTable("users")
          .addColumn("signed_up", "integer", (col) => col.notNull().defaultTo(0))
          .execute();
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.schema.alterTable("users").dropColumn("signed_up").execute();
      },
    },

    // One account manages every wedding and every account: the admin there was
    // from the start. Without one, the first person to sign in becomes it.
    "2026_12_26_0003_master_account": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema
          .alterTable("users")
          .addColumn("master", "integer", (col) => col.notNull().defaultTo(0))
          .execute();
        await sql`CREATE UNIQUE INDEX uq_users_single_master ON users (master) WHERE master = 1`.execute(db);
        await chooseMaster(db);
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.schema.dropIndex("uq_users_single_master").execute();
        await db.schema.alterTable("users").dropColumn("master").execute();
      },
    },

    // Google accounts that sign someone in, next to their password or instead
    // of it, and everyone's email: one account per email. The accounts there
    // are have none until they add it.
    "2026_12_27_0001_google_and_emails": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema
          .createTable("user_identities")
          .addColumn("id", "integer", id)
          .addColumn("user_id", "integer", (col) => col.notNull().references("users.id").onDelete("cascade"))
          .addColumn("provider", "text", (col) => col.notNull())
          .addColumn("subject", "text", (col) => col.notNull())
          .addColumn("linked_at", "bigint", (col) => col.notNull())
          .execute();
        await db.schema
          .createIndex("uq_user_identities_subject")
          .unique()
          .on("user_identities")
          .columns(["provider", "subject"])
          .execute();
        await db.schema
          .createIndex("uq_user_identities_user")
          .unique()
          .on("user_identities")
          .columns(["user_id", "provider"])
          .execute();
        await db.schema.alterTable("users").addColumn("email", "text").execute();
        await db.schema.createIndex("uq_users_email").unique().on("users").column("email").execute();
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.schema.dropIndex("uq_users_email").execute();
        await db.schema.alterTable("users").dropColumn("email").execute();
        await db.schema.dropTable("user_identities").execute();
      },
    },

    // Links that let someone into a wedding, once.
    "2026_12_27_invites": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema
          .createTable("event_invites")
          .addColumn("id", "integer", id)
          .addColumn("event_id", "integer", (col) => col.notNull().references("events.id").onDelete("cascade"))
          .addColumn("token_hash", "text", (col) => col.notNull().unique())
          .addColumn("role", "text", (col) => col.notNull())
          .addColumn("receipts", "text", (col) => col.notNull())
          .addColumn("created_by", "integer", (col) => col.notNull().references("users.id").onDelete("cascade"))
          .addColumn("created_at", "bigint", (col) => col.notNull())
          .addColumn("expires_at", "bigint", (col) => col.notNull())
          .execute();
        await db.schema.createIndex("ix_event_invites_event_id").on("event_invites").column("event_id").execute();
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.schema.dropTable("event_invites").execute();
      },
    },

    // How much receipts may take, once the master account changes it: a wedding's, and all of them together.
    "2026_12_27_storage_limits": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema.alterTable("events").addColumn("storage_limit_mb", "integer").execute();
        await db.schema
          .createTable("app_settings")
          .addColumn("id", "integer", id)
          .addColumn("name", "text", (col) => col.notNull().unique())
          .addColumn("value", "integer", (col) => col.notNull())
          .execute();
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.schema.dropTable("app_settings").execute();
        await db.schema.alterTable("events").dropColumn("storage_limit_mb").execute();
      },
    },

    // How many weddings an account may own, where the master account chose another number than the usual one.
    "2026_12_27_wedding_limit": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema.alterTable("users").addColumn("wedding_limit", "integer").execute();
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.schema.alterTable("users").dropColumn("wedding_limit").execute();
      },
    },

    // The contact in the privacy notice, once the master account changes it.
    "2026_12_28_app_texts": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema
          .createTable("app_texts")
          .addColumn("id", "integer", id)
          .addColumn("name", "text", (col) => col.notNull().unique())
          .addColumn("value", "text", (col) => col.notNull())
          .execute();
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.schema.dropTable("app_texts").execute();
      },
    },

    // Guests deleted before the history learned to forget them. There is no way back from this one.
    "2026_12_28_forget_deleted_guests": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        for (const event of await db.selectFrom("events").select("id").execute()) await forgetGoneGuests(db, event.id);
      },
      async down() {},
    },

    // Accounts the master account keeps out, until it lets them back in.
    "2026_12_29_blocked_accounts": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema
          .alterTable("users")
          .addColumn("blocked_at", dialect === "postgres" ? "bigint" : "integer")
          .execute();
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.schema.alterTable("users").dropColumn("blocked_at").execute();
      },
    },

    // The animated invitation RSVP links open with. Empty columns: a wedding
    // without one keeps opening the form.
    "2026_12_30_guest_invitation": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        for (const column of INVITATION_COLUMNS)
          await db.schema.alterTable("event_details").addColumn(column, "text").execute();
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        for (const column of INVITATION_COLUMNS)
          await db.schema.alterTable("event_details").dropColumn(column).execute();
      },
    },

    // How the app is decorated: vines, leaves, growing numbers.
    "2026_12_31_app_look": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema
          .alterTable("event_details")
          .addColumn("look", "text", (col) => col.notNull().defaultTo("vine-numbers"))
          .execute();
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.schema.alterTable("event_details").dropColumn("look").execute();
      },
    },

    // What titles are written in and what the pages look made of, apart from
    // the look. The Save the Date look had both: it keeps its painted paper,
    // while titles are simple everywhere until the couple picks (their wish).
    "2026_12_31_lettering_and_material": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema
          .alterTable("event_details")
          .addColumn("lettering", "text", (col) => col.notNull().defaultTo("simple"))
          .execute();
        await db.schema
          .alterTable("event_details")
          .addColumn("material", "text", (col) => col.notNull().defaultTo("smooth"))
          .execute();
        await db
          .updateTable("event_details")
          .set({ material: "watercolour" })
          .where("look", "=", "save-the-date")
          .execute();
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.schema.alterTable("event_details").dropColumn("material").execute();
        await db.schema.alterTable("event_details").dropColumn("lettering").execute();
      },
    },

    // The most the couple wants to spend in all, in the currency they typed it in.
    "2026_12_31_wedding_budget": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema.alterTable("event_details").addColumn("budget_amount", "double precision").execute();
        await db.schema.alterTable("event_details").addColumn("budget_currency", "text").execute();
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.schema.alterTable("event_details").dropColumn("budget_currency").execute();
        await db.schema.alterTable("event_details").dropColumn("budget_amount").execute();
      },
    },

    // Other expenses can have a link, such as the shop's page.
    "2026_12_31_other_expense_link": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async up(db: Kysely<any>) {
        await db.schema.alterTable("other_expenses").addColumn("link", "text").execute();
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async down(db: Kysely<any>) {
        await db.schema.alterTable("other_expenses").dropColumn("link").execute();
      },
    },
  };
}

const INVITATION_COLUMNS = ["invitation_design", "invitation_names", "invitation_message"];

/** The planning tables there were when weddings came. */
const TABLES_OF_AN_EVENT = [
  "tables",
  "guests",
  "venues",
  "attires",
  "decorations",
  "entertainments",
  "photo_videos",
  "other_expenses",
  "payments",
  "attachments",
  "tasks",
  "event_details",
  "room_plan",
  "room_features",
  "audit_log",
] as const;

/** Indexes that allow one such row: [name, table, column, value]. */
const ONE_PER_EVENT = [
  ["uq_tables_single_parents", "tables", "table_type", "parents"],
  ["uq_tables_single_wedding_party", "tables", "table_type", "wedding_party"],
  ["uq_guests_single_bride", "guests", "guest_type", "bride"],
  ["uq_guests_single_groom", "guests", "guest_type", "groom"],
] as const;

/** Columns that hold an item's rates: the chosen day and the BNR rate of that day. */
const ITEM_RATE_COLUMNS = [
  ["rate_on", "rate"],
  ["rest_rate_on", "rest_rate"],
] as const;

/** Words that place an existing "other" decor item in one of the new categories, checked in this order. */
const DECOR_CATEGORY_WORDS: Array<[string, string[]]> = [
  ["candles", ["lumanar", "lumânăr", "candel", "candle", "felinar", "lantern"]],
  [
    "backdrop",
    ["arcad", "panou", "fundal", "photo corner", "photocorner", "colt foto", "colț foto", "backdrop", "arch"],
  ],
  [
    "signage",
    [
      "placut",
      "plăcuț",
      "numere de masa",
      "numere de masă",
      "numar de masa",
      "număr de masă",
      "plan de asezare",
      "plan de așezare",
      "semn",
      "signs",
      "signage",
      "table number",
      "seating chart",
    ],
  ],
  [
    "textiles",
    [
      "fata de masa",
      "fețe de masă",
      "fete de masa",
      "fata de masă",
      "huse",
      "servet",
      "șervet",
      "naproan",
      "voal",
      "textil",
      "linen",
      "napkin",
      "tablecloth",
      "table runner",
      "chair cover",
    ],
  ],
];

/**
 * Words (Romanian and English, lower case, without diacritics where they vary)
 * that place an existing attire item in a category, checked in this order.
 */
const ATTIRE_CATEGORY_WORDS: Array<[string, string[]]> = [
  ["alterations", ["croitor", "ajustar", "retus", "alteration", "tailor"]],
  ["jewelry", ["bijuter", "cercei", "colier", "bratar", "brățar", "jewel", "earring", "necklace", "bracelet"]],
  ["shoes", ["pantof", "incaltaminte", "încălțăminte", "sandal", "shoe"]],
  ["dress", ["rochi", "dress", "gown"]],
  ["suit", ["costum", "sacou", "smoching", "suit", "tuxedo"]],
  ["shirt", ["camas", "cămaș", "shirt"]],
  [
    "accessories",
    [
      "voal",
      "papion",
      "cravat",
      "butoni",
      "accesori",
      "veil",
      "bow tie",
      "necktie",
      "cufflink",
      "belt",
      "curea",
      "lenjerie",
      "accessor",
    ],
  ],
];

/** Columns added for vendor team menus and other expense categories. */
const VENDOR_TEAM_COLUMNS = [
  { table: "entertainments", column: "team_menus_standard", type: "integer" },
  { table: "entertainments", column: "team_menus_vegetarian", type: "integer" },
  { table: "photo_videos", column: "team_menus_standard", type: "integer" },
  { table: "photo_videos", column: "team_menus_vegetarian", type: "integer" },
  { table: "venues", column: "price_menu_vendor", type: "double precision" },
  { table: "other_expenses", column: "category", type: "text" },
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function existingColumns(db: Kysely<any>): Promise<Set<string>> {
  const tables = await db.introspection.getTables();
  return new Set(tables.flatMap((table) => table.columns.map((column) => `${table.name}.${column.name}`)));
}

/** Adds the vendor team menu columns and the expense category, skipping any already there. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function addVendorTeamMenus(db: Kysely<any>) {
  const existing = await existingColumns(db);
  for (const { table, column, type } of VENDOR_TEAM_COLUMNS) {
    if (existing.has(`${table}.${column}`)) continue;
    await db.schema
      .alterTable(table)
      .addColumn(column, type, (col) => (column === "category" ? col.notNull().defaultTo("other") : col))
      .execute();
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function dropVendorTeamMenus(db: Kysely<any>) {
  const existing = await existingColumns(db);
  for (const { table, column } of [...VENDOR_TEAM_COLUMNS].reverse()) {
    if (existing.has(`${table}.${column}`)) await db.schema.alterTable(table).dropColumn(column).execute();
  }
}

/** Rewrites every stored list of children's menus so it holds only "child" or "vegetarian". */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function onlyChildrenMenus(db: Kysely<any>) {
  const stored = await db
    .selectFrom("guests")
    .select(["id", "children_menus as menus"])
    .where("children_menus", "like", "%standard%")
    .execute();
  const readList = (text: string): unknown[] | null => {
    try {
      const value: unknown = JSON.parse(text);
      return Array.isArray(value) ? value : null;
    } catch {
      return null;
    }
  };
  for (const { id, menus } of stored) {
    const list = readList(String(menus));
    if (!list) continue;
    const childrenOnly = list.map((menu) => (menu === "vegetarian" ? menu : "child"));
    await db
      .updateTable("guests")
      .set({ children_menus: JSON.stringify(childrenOnly) })
      .where("id", "=", id)
      .execute();
  }
}

/** Replaces text in the stored rows of every change history entry (both dialects store them as JSON text). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function renameInHistory(db: Kysely<any>, from: string[], to: string) {
  for (const old of from) {
    await db
      .updateTable("audit_log")
      .set({
        before_rows: sql`replace(before_rows, ${old}, ${to})`,
        after_rows: sql`replace(after_rows, ${old}, ${to})`,
      })
      .where((eb) => eb.or([eb("before_rows", "like", `%${old}%`), eb("after_rows", "like", `%${old}%`)]))
      .execute();
  }
}
