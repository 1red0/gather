import fs from "node:fs";
import path from "node:path";

import { Kysely, PostgresDialect, SqliteDialect } from "kysely";
import { Migrator, type MigrationResultSet } from "kysely/migration";

import { resolveDatabaseConfig, type DatabaseConfig, type DialectName } from "./config";
import { buildMigrations } from "./migrations";
import type { Database } from "./types";

export type { Database } from "./types";
export type DB = Kysely<Database>;

/**
 * Creates a Kysely instance for the configured database. Drivers are imported
 * lazily, so a Postgres deployment never loads the native SQLite module.
 */
export function createDb(config: DatabaseConfig = resolveDatabaseConfig()): DB {
  if (config.dialect === "postgres") {
    return new Kysely<Database>({
      dialect: new PostgresDialect({
        pool: async () => {
          const { Pool } = await import("pg");
          // Serverless functions are short-lived: keep few connections per
          // instance and use the provider's pooled connection string.
          return new Pool({ connectionString: config.location, max: Number(process.env.DATABASE_POOL_MAX ?? 3) });
        },
      }),
    });
  }

  return new Kysely<Database>({
    dialect: new SqliteDialect({
      database: async () => {
        const { default: BetterSqlite3 } = await import("better-sqlite3");
        fs.mkdirSync(path.dirname(config.location), { recursive: true });
        const sqlite = new BetterSqlite3(config.location);
        sqlite.pragma("journal_mode = WAL");
        sqlite.pragma("foreign_keys = ON");
        return sqlite;
      },
    }),
  });
}

export async function migrateToLatest(db: DB, dialect: DialectName): Promise<MigrationResultSet> {
  const migrator = new Migrator({
    db,
    provider: { getMigrations: async () => buildMigrations(dialect) },
  });
  return migrator.migrateToLatest();
}

interface DbState {
  db: DB;
  ready: Promise<DB>;
}

// Kept on globalThis so dev-server hot reloads reuse one connection.
const globalForDb = globalThis as typeof globalThis & { __weddingPlannerDb?: DbState };

/**
 * The application's single database handle. The schema is migrated on first
 * use (Kysely's migrator takes a lock, so concurrent cold starts are safe);
 * set `DATABASE_AUTO_MIGRATE=false` to only migrate with `pnpm db:migrate`.
 */
export function getDb(): Promise<DB> {
  if (!globalForDb.__weddingPlannerDb) {
    const config = resolveDatabaseConfig();
    const db = createDb(config);
    const autoMigrate = process.env.DATABASE_AUTO_MIGRATE !== "false";
    const ready = autoMigrate
      ? migrateToLatest(db, config.dialect).then(({ error }) => {
          if (error) throw error;
          return db;
        })
      : Promise.resolve(db);
    ready.catch(() => {
      // Let the next request try again instead of caching the failure.
      delete globalForDb.__weddingPlannerDb;
    });
    globalForDb.__weddingPlannerDb = { db, ready };
  }
  return globalForDb.__weddingPlannerDb.ready;
}

export function getDialect(): DialectName {
  return resolveDatabaseConfig().dialect;
}
