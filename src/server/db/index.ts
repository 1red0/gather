import fs from "node:fs";
import path from "node:path";

import { Kysely, PostgresDialect, SqliteDialect, sql } from "kysely";
import { Migrator, type Migration, type MigrationResultSet } from "kysely/migration";

import { noteQuery } from "../monitoring";

import { resolveDatabaseConfig, type DatabaseConfig, type DialectName } from "./config";
import { eventScope } from "./event-scope";
import { buildMigrations } from "./migrations";
import { readOnlyGuard } from "./read-only";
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
      plugins: [readOnlyGuard(), eventScope()],
      log: noteQuery,
      dialect: new PostgresDialect({
        pool: async () => {
          const { Pool } = await import("pg");
          // Serverless functions are short-lived: keep few connections per
          // instance and use the provider's pooled connection string.
          // Opening a connection to a hosted database takes several round
          // trips (TCP, TLS, sign-in), so idle connections are kept for a
          // while and the next click reuses them (pg's default is 10 s).
          const pool = new Pool({
            connectionString: config.location,
            max: Number(process.env.DATABASE_POOL_MAX ?? 3),
            idleTimeoutMillis: Number(process.env.DATABASE_POOL_IDLE_MS ?? 60_000),
          });
          if (process.env.VERCEL) {
            // On Vercel (Fluid compute), close idle connections cleanly
            // before the instance is suspended instead of leaking them.
            const { attachDatabasePool } = await import("@vercel/functions");
            attachDatabasePool(pool);
          }
          return pool;
        },
      }),
    });
  }

  return new Kysely<Database>({
    plugins: [readOnlyGuard(), eventScope()],
    log: noteQuery,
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

/** The names of the migrations this database already has. */
async function appliedMigrations(db: DB): Promise<string[]> {
  try {
    const { rows } = await sql<{ name: string }>`select name from kysely_migration`.execute(db);
    return rows.map((row) => row.name);
  } catch {
    return []; // No migration table yet.
  }
}

/**
 * This build's migrations, plus an empty stand-in for each one the database
 * has and this build doesn't know: another branch's preview ran it (previews
 * share the database with production), and Kysely would refuse to run anything.
 */
async function knownMigrations(db: DB, dialect: DialectName): Promise<Record<string, Migration>> {
  const others = (await appliedMigrations(db)).map((name) => [name, { up: () => Promise.resolve() }] as const);
  return { ...Object.fromEntries(others), ...buildMigrations(dialect) };
}

export async function migrateToLatest(db: DB, dialect: DialectName): Promise<MigrationResultSet> {
  // Read before the migrator starts: it holds SQLite's only connection.
  const migrations = await knownMigrations(db, dialect);
  const migrator = new Migrator({
    // Migrations change every wedding, and tables that don't have them yet.
    db: db.withoutPlugins(),
    provider: { getMigrations: () => Promise.resolve(migrations) },
    // Preview builds share the database with production, so a branch's
    // migration can run before one that sorts earlier: run whatever is missing.
    allowUnorderedMigrations: true,
  });
  return migrator.migrateToLatest();
}

/** Kysely gives a failed migration's error back instead of throwing it. */
export function throwIfFailed(error: unknown): void {
  if (error !== undefined) throw error instanceof Error ? error : new Error("A migration failed", { cause: error });
}

/**
 * True when every known migration is already recorded. Checked without a
 * lock, so the usual case (nothing to do) never touches the migration lock.
 */
async function isUpToDate(db: DB, dialect: DialectName): Promise<boolean> {
  const applied = new Set(await appliedMigrations(db));
  return Object.keys(buildMigrations(dialect)).every((name) => applied.has(name));
}

/**
 * Brings the schema up to date. On Postgres the migration runs over the
 * direct connection (`DATABASE_URL_UNPOOLED`) when there is one: Kysely's
 * migration lock is a session-level advisory lock, which a transaction-mode
 * pooler such as Neon's pgbouncer can leave held forever.
 */
async function ensureMigrated(db: DB, config: DatabaseConfig): Promise<void> {
  if (await isUpToDate(db, config.dialect)) return;
  const direct = config.dialect === "postgres" ? process.env.DATABASE_URL_UNPOOLED?.trim() : undefined;
  const migrationDb = direct ? createDb({ ...config, location: direct }) : db;
  try {
    const { error } = await migrateToLatest(migrationDb, config.dialect);
    throwIfFailed(error);
  } finally {
    if (migrationDb !== db) await migrationDb.destroy();
  }
}

interface DbState {
  db: DB;
  ready: Promise<DB>;
}

// Kept on globalThis so dev-server hot reloads reuse one connection.
const globalForDb = globalThis as typeof globalThis & { __weddingPlannerDb?: DbState };

/**
 * Whether this server migrates the database by itself. A Vercel preview shares
 * the production database, so a PR that is still in review must not change it:
 * there, migrations wait for the release. Set `DATABASE_AUTO_MIGRATE=true` for
 * previews that have a database of their own.
 */
export function shouldAutoMigrate(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.DATABASE_AUTO_MIGRATE === "true") return true;
  if (env.DATABASE_AUTO_MIGRATE === "false") return false;
  return env.VERCEL_ENV !== "preview";
}

/**
 * The application's single database handle. The schema is migrated on first
 * use when migrations are pending (see ensureMigrated), except where
 * shouldAutoMigrate says no; there, run `pnpm db:migrate`.
 */
export function getDb(): Promise<DB> {
  if (!globalForDb.__weddingPlannerDb) {
    const config = resolveDatabaseConfig();
    const db = createDb(config);
    const ready = shouldAutoMigrate() ? ensureMigrated(db, config).then(() => db) : Promise.resolve(db);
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
