/**
 * Replaces everything in the database in DATABASE_URL with the contents of a
 * backup made by `pnpm db:backup`. Accounts come from the backup too, and
 * everyone is signed out.
 *
 *   pnpm db:restore backups/wedding-planner-2026-12-17_14-30.db --yes
 *
 * Without --yes it only shows what would be restored. Take a fresh backup
 * first if the current data might still be needed.
 */
import "./load-env";

import fs from "node:fs";
import path from "node:path";

import { createDb, migrateToLatest } from "@/lib/db";
import { describeDatabase, resolveDatabaseConfig } from "@/lib/db/config";
import { copyAllData, countRows } from "@/lib/db/copy";

async function main() {
  const args = process.argv.slice(2);
  const file = args.find((arg) => !arg.startsWith("--"));
  if (!file) throw new Error("Usage: pnpm db:restore <backup.db> [--yes]");
  const sourcePath = path.resolve(file);
  if (!fs.existsSync(sourcePath)) throw new Error(`File not found: ${sourcePath}`);

  const targetConfig = resolveDatabaseConfig();
  const source = createDb({ dialect: "sqlite", location: sourcePath });
  const target = createDb(targetConfig);
  try {
    // Bring both to the current schema; for the backup this only adds new, empty tables.
    for (const [db, dialect] of [[source, "sqlite"], [target, targetConfig.dialect]] as const) {
      const { error } = await migrateToLatest(db, dialect);
      if (error) throw error;
    }
    const counts = await countRows(source);
    console.log(`Backup ${sourcePath}`);
    for (const [table, count] of Object.entries(counts)) console.log(`  ${table.padEnd(15)} ${count}`);

    if (!args.includes("--yes")) {
      console.log(`\nNothing was changed. To replace ALL data in ${describeDatabase(targetConfig)} with this backup, add --yes.`);
      return;
    }
    console.log(`\nRestoring into ${describeDatabase(targetConfig)}`);
    await target.deleteFrom("sessions").execute();
    await copyAllData(source, target, targetConfig.dialect, console.log);
    console.log("Done.");
  } finally {
    await source.destroy();
    await target.destroy();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
