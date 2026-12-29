/**
 * Applies pending schema migrations to the database in DATABASE_URL
 * (default: the local SQLite file).
 *
 *   pnpm db:migrate
 */
import "./load-env";

import { createDb, migrateToLatest } from "@/server/db";
import { describeDatabase, resolveDatabaseConfig } from "@/server/db/config";

async function main() {
  const config = resolveDatabaseConfig();
  console.log(`Migrating ${describeDatabase(config)}`);
  const db = createDb(config);
  try {
    const { error, results } = await migrateToLatest(db, config.dialect);
    for (const result of results ?? []) {
      console.log(`  ${result.status.padEnd(11)} ${result.migrationName}`);
    }
    if (error) throw error;
    if (!results?.length) console.log("  Already up to date.");
  } finally {
    await db.destroy();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
