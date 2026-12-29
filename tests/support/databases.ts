/** Databases of a test's own, next to the one the app uses: an old one to bring up to date, or a backup. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { Migrator, type Migration } from "kysely/migration";
import { expect } from "vitest";

import { createDb, getDialect, migrateToLatest } from "@/server/db";
import { buildMigrations } from "@/server/db/migrations";
import type { AnyDb } from "@/server/db/migrations/ddl";

type Database = ReturnType<typeof createDb>;

/** Opens a new SQLite file for `work`, and deletes it afterwards. */
export async function withDatabaseFile<T>(work: (db: Database, folder: string) => Promise<T>): Promise<T> {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "gather-database-"));
  const db = createDb({ dialect: "sqlite", location: path.join(folder, "test.db") });
  try {
    return await work(db, folder);
  } finally {
    await db.destroy();
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/** An empty backup, with the tables there are now. */
export const withBackup = <T>(work: (backup: Database, folder: string) => Promise<T>) =>
  withDatabaseFile(async (backup, folder) => {
    expect((await migrateToLatest(backup, "sqlite")).error).toBeUndefined();
    return work(backup, folder);
  });

/** One of the app's migrations, with the way back it must have. */
export function migrationNamed(name: string): Required<Migration> {
  const migration = buildMigrations(getDialect())[name];
  if (!migration?.down) throw new Error(`No migration ${name} that can be taken back`);
  return migration as Required<Migration>;
}

/** Runs these migrations on a database. */
export const migratorOf = (db: AnyDb, migrations: Record<string, Migration>) =>
  new Migrator({ db, provider: { getMigrations: async () => migrations }, allowUnorderedMigrations: true });

export interface OldDatabase {
  db: AnyDb;
  /** Goes on, or back, to this migration. */
  migrateTo: (name: string) => Promise<void>;
  /** Runs what is left. */
  finish: () => Promise<void>;
  /** Takes the last migration back. */
  undoLast: () => Promise<void>;
}

/** A database as it was once `last` had run. Pass fewer migrations to stop at an earlier one than today's. */
export const withOldDatabase = <T>(
  last: string,
  work: (old: OldDatabase) => Promise<T>,
  migrations = buildMigrations("sqlite"),
): Promise<T> =>
  withDatabaseFile(async (file) => {
    const db = file.withoutPlugins() as AnyDb;
    const migrator = migratorOf(db, migrations);
    const migrateTo = async (name: string) => expect((await migrator.migrateTo(name)).error).toBeUndefined();
    await migrateTo(last);
    return work({
      db,
      migrateTo,
      finish: async () => expect((await migrator.migrateToLatest()).error).toBeUndefined(),
      undoLast: async () => expect((await migrator.migrateDown()).error).toBeUndefined(),
    });
  });
