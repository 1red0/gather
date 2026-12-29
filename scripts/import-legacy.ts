/**
 * Copies the data from the Python/FastAPI version's SQLite database into the
 * database in DATABASE_URL (local SQLite or PostgreSQL). Record IDs are kept.
 *
 *   pnpm db:import-legacy ../../python/wedding-planner/database.db
 *   pnpm db:import-legacy <path> --replace   # empty the target first
 *
 * Nothing is written unless every row converts cleanly.
 */
import "./load-env";

import fs from "node:fs";
import path from "node:path";

import BetterSqlite3 from "better-sqlite3";

import { runAs } from "@/server/actor";
import { firstEventId } from "@/server/auth/memberships";
import { createDb, migrateToLatest, throwIfFailed } from "@/server/db";
import { describeDatabase, resolveDatabaseConfig } from "@/server/db/config";

import { convert } from "./legacy/convert";
import { writeLegacy } from "./legacy/write";

function usage(message?: string): never {
  if (message) console.error(message);
  console.error("Usage: pnpm db:import-legacy <path-to-old-database.db> [--replace]");
  process.exit(1);
}

/** The old database's rows; ends the script when one of them can't be converted. */
function readSource(file: string) {
  if (!fs.existsSync(file)) usage(`File not found: ${file}`);
  const source = new BetterSqlite3(file, { readonly: true, fileMustExist: true });
  const { data, problems, notes } = convert(source);
  source.close();
  for (const note of notes) console.warn(`  ${note}`);
  if (!problems.length) return data;
  console.error("The old data could not be converted; nothing was written:");
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}

async function main() {
  const args = process.argv.slice(2);
  const replace = args.includes("--replace");
  const sourcePath = args.find((arg) => !arg.startsWith("--"));
  if (!sourcePath) usage();
  const file = path.resolve(sourcePath);
  const data = readSource(file);

  const config = resolveDatabaseConfig();
  console.log(`Importing ${file}\n     into ${describeDatabase(config)}`);
  const db = createDb(config);
  try {
    const { error } = await migrateToLatest(db, config.dialect);
    throwIfFailed(error);
    // The old version had one wedding: it goes into the first one here.
    await runAs({ userId: null, name: "import", eventId: await firstEventId(db) }, () =>
      writeLegacy(db, data, { replace, dialect: config.dialect }),
    );
    for (const [table, rows] of Object.entries(data)) console.log(`  ${table.padEnd(15)} ${rows.length}`);
    console.log("Done.");
  } finally {
    await db.destroy();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
