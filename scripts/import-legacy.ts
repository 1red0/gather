/**
 * Copies the data from the Python/FastAPI version's SQLite database into the
 * database in DATABASE_URL (local SQLite or PostgreSQL). Record IDs are kept.
 *
 *   pnpm db:import-legacy ../../python/wedding-planner/database.db
 *   pnpm db:import-legacy <path> --replace   # empty the target first
 *
 * The old database stored enum values by name (e.g. "BRIDE", "GUESTS_10");
 * they are converted to the lowercase API values. Nothing is written unless
 * every row converts cleanly.
 */
import "./load-env";

import fs from "node:fs";
import path from "node:path";

import BetterSqlite3 from "better-sqlite3";
import { sql } from "kysely";

import { runAs } from "@/lib/audit";
import { firstEventId } from "@/lib/auth/users";
import { createDb, migrateToLatest, type DB } from "@/lib/db";
import { describeDatabase, resolveDatabaseConfig } from "@/lib/db/config";
import {
  ATTIRE_TYPES,
  DECORATION_TYPES,
  DRINKS_PRICE_MODES,
  ENTERTAINMENT_TYPES,
  GUEST_SIDES,
  GUEST_TYPES,
  MENU_TYPES,
  PHOTO_VIDEO_TYPES,
  RSVP_STATUSES,
  MAX_TABLE_SEATS,
  MIN_TABLE_SEATS,
  TABLE_TYPES,
  WEDDING_PARTY_TABLE_NUMBER,
  compareTables,
} from "@/lib/domain/enums";

type Row = Record<string, unknown>;

const TABLES_IN_INSERT_ORDER = [
  "tables",
  "venues",
  "attires",
  "decorations",
  "entertainments",
  "photo_videos",
  "guests",
] as const;

function usage(message?: string): never {
  if (message) console.error(message);
  console.error("Usage: pnpm db:import-legacy <path-to-old-database.db> [--replace]");
  process.exit(1);
}

class Converter {
  readonly problems: string[] = [];

  enumValue<T extends string>(
    table: string,
    row: Row,
    column: string,
    allowed: readonly T[],
    aliases: Record<string, T> = {},
  ): T {
    const raw = String(row[column] ?? "");
    const value = raw.toLowerCase();
    if (aliases[value]) return aliases[value];
    if (allowed.includes(value as T)) return value as T;
    this.problems.push(`${table} #${row.id}: unknown ${column} "${raw}"`);
    return allowed[0];
  }
}

function convert(source: BetterSqlite3.Database) {
  const read = (table: string): Row[] => {
    const exists = source.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table);
    return exists ? (source.prepare(`SELECT * FROM "${table}" ORDER BY id`).all() as Row[]) : [];
  };
  const c = new Converter();
  const text = (value: unknown) => (value === null || value === undefined || value === "" ? null : String(value));
  const num = (value: unknown) => (value === null || value === undefined || value === "" ? null : Number(value));

  const tables = read("tables").map((row) => {
    const capacity = Number(row.capacity);
    // Older versions had 8 and 10 seat guest tables; now one type of 2 to 15 seats.
    const table_type = c.enumValue("tables", row, "table_type", TABLE_TYPES, {
      guests_8: "guests",
      guests_10: "guests",
    });
    if (!Number.isInteger(capacity) || capacity < MIN_TABLE_SEATS || capacity > MAX_TABLE_SEATS) {
      c.problems.push(
        `tables #${row.id}: a table has ${MIN_TABLE_SEATS} to ${MAX_TABLE_SEATS} seats, found ${capacity}`,
      );
    }
    return { id: Number(row.id), table_number: 0, name: text(row.name), table_type, capacity };
  });
  // Numbers as the app gives them: the wedding party table 1, the rest from 2 in list order.
  let nextNumber = WEDDING_PARTY_TABLE_NUMBER + 1;
  for (const table of [...tables].sort(compareTables)) {
    table.table_number = table.table_type === "wedding_party" ? WEDDING_PARTY_TABLE_NUMBER : nextNumber++;
  }
  const tableIds = new Set(tables.map((table) => table.id));

  const venues = read("venues").map((row) => ({
    id: Number(row.id),
    name: String(row.name),
    address: text(row.address),
    contact_email: text(row.contact_email),
    contact_phone: text(row.contact_phone),
    contact_website: text(row.contact_website),
    capacity: num(row.capacity),
    price_menu_standard: num(row.price_menu_standard),
    price_menu_vegetarian: num(row.price_menu_vegetarian),
    price_drinks: num(row.price_drinks),
    drinks_price_mode: c.enumValue("venues", row, "drinks_price_mode", DRINKS_PRICE_MODES, {
      per_person: "fixed_per_person",
    }),
  }));

  const attires = read("attires").map((row) => ({
    id: Number(row.id),
    attire_type: c.enumValue("attires", row, "attire_type", ATTIRE_TYPES),
    description: text(row.description),
    price: num(row.price),
  }));

  const decorations = read("decorations").map((row) => ({
    id: Number(row.id),
    name: String(row.name),
    description: text(row.description),
    price: num(row.price),
    quantity: num(row.quantity),
    decoration_type: c.enumValue("decorations", row, "decoration_type", DECORATION_TYPES),
  }));

  const entertainments = read("entertainments").map((row) => ({
    id: Number(row.id),
    type: c.enumValue("entertainments", row, "type", ENTERTAINMENT_TYPES),
    description: text(row.description),
    price: num(row.price),
  }));

  const photoVideos = read("photo_videos").map((row) => ({
    id: Number(row.id),
    type: c.enumValue("photo_videos", row, "type", PHOTO_VIDEO_TYPES),
    description: text(row.description),
    contact_email: text(row.contact_email),
    contact_phone: text(row.contact_phone),
    contact_website: text(row.contact_website),
    price: num(row.price),
  }));

  const guestRows = read("guests");
  const guestIds = new Set(guestRows.map((row) => Number(row.id)));
  const guests = guestRows.map((row) => {
    let tableId = num(row.table_id);
    if (tableId !== null && !tableIds.has(tableId)) {
      console.warn(`  guests #${row.id}: table ${tableId} no longer exists; leaving the guest unassigned`);
      tableId = null;
    }
    let partnerId = num(row.partner_id);
    if (partnerId !== null && !guestIds.has(partnerId)) {
      console.warn(`  guests #${row.id}: partner ${partnerId} no longer exists; removing the link`);
      partnerId = null;
    }
    return {
      id: Number(row.id),
      name: String(row.name),
      guest_type: c.enumValue("guests", row, "guest_type", GUEST_TYPES),
      guest_side: c.enumValue("guests", row, "guest_side", GUEST_SIDES),
      phone: text(row.phone),
      partner_id: partnerId,
      plus_one: (Number(row.plus_one) ? 1 : 0) as 0 | 1,
      rsvp_status: c.enumValue("guests", row, "rsvp_status", RSVP_STATUSES),
      table_id: tableId,
      menu_type: c.enumValue("guests", row, "menu_type", MENU_TYPES),
    };
  });

  return {
    problems: c.problems,
    data: { tables, venues, attires, decorations, entertainments, photo_videos: photoVideos, guests },
  };
}

async function countRows(db: DB): Promise<number> {
  let total = 0;
  for (const table of TABLES_IN_INSERT_ORDER) {
    const row = await db
      .selectFrom(table)
      .select((eb) => eb.fn.countAll().as("count"))
      .executeTakeFirstOrThrow();
    total += Number(row.count);
  }
  return total;
}

async function main() {
  const args = process.argv.slice(2);
  const replace = args.includes("--replace");
  const sourcePath = args.find((arg) => !arg.startsWith("--"));
  if (!sourcePath) usage();
  const resolvedSource = path.resolve(sourcePath);
  if (!fs.existsSync(resolvedSource)) usage(`File not found: ${resolvedSource}`);

  const source = new BetterSqlite3(resolvedSource, { readonly: true, fileMustExist: true });
  const { problems, data } = convert(source);
  source.close();
  if (problems.length) {
    console.error("The old data could not be converted; nothing was written:");
    for (const problem of problems) console.error(`  ${problem}`);
    process.exit(1);
  }

  const config = resolveDatabaseConfig();
  console.log(`Importing ${resolvedSource}\n     into ${describeDatabase(config)}`);
  const db = createDb(config);
  try {
    const { error } = await migrateToLatest(db, config.dialect);
    if (error) throw error;

    // The old version had one wedding: it goes into the first one here.
    await runAs({ userId: null, name: "import", eventId: await firstEventId(db) }, async () => {
      const existing = await countRows(db);
      if (existing > 0 && !replace) {
        throw new Error(`The target database already has ${existing} rows. Re-run with --replace to empty it first.`);
      }

      await db.transaction().execute(async (trx) => {
        if (replace) {
          await trx.updateTable("guests").set({ partner_id: null }).execute();
          for (const table of [...TABLES_IN_INSERT_ORDER].reverse()) {
            await trx.deleteFrom(table).execute();
          }
        }
        for (const table of TABLES_IN_INSERT_ORDER) {
          // Partners reference other guests, so link them after every guest exists.
          const rows: Row[] =
            table === "guests" ? data.guests.map((guest) => ({ ...guest, partner_id: null })) : data[table];
          // Insert in chunks to stay under parameter limits.
          for (let index = 0; index < rows.length; index += 200) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const chunk = rows.slice(index, index + 200) as any;
            await trx.insertInto(table).values(chunk).execute();
          }
          console.log(`  ${table.padEnd(15)} ${rows.length}`);
        }
        for (const guest of data.guests) {
          if (guest.partner_id !== null) {
            await trx.updateTable("guests").set({ partner_id: guest.partner_id }).where("id", "=", guest.id).execute();
          }
        }

        if (config.dialect === "postgres") {
          // IDs were inserted explicitly; move each identity sequence past them.
          for (const table of TABLES_IN_INSERT_ORDER) {
            await sql`SELECT setval(pg_get_serial_sequence(${table}, 'id'), COALESCE((SELECT MAX(id) FROM ${sql.table(table)}), 0) + 1, false)`.execute(
              trx,
            );
          }
        }
      });
    });
    console.log("Done.");
  } finally {
    await db.destroy();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
