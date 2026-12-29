/**
 * Copies the database in DATABASE_URL (e.g. the Vercel Postgres database)
 * into a new SQLite file. The source is only read, never changed.
 *
 *   pnpm db:backup                    # backups/wedding-planner-<date-time>.db
 *   pnpm db:backup path/to/file.db
 *
 * Everything is copied except login sessions. Receipts and photos go into a
 * folder next to the file (<file>-files): keep the two together. For the
 * production files, .env.local also needs the Blob store's variables
 * (`vercel env pull`). Restore with `pnpm db:restore`.
 */
import "./load-env";

import fs from "node:fs";
import path from "node:path";

import { copyFiles, filesFolder } from "@/server/backup-files";
import { createDb, migrateToLatest, throwIfFailed } from "@/server/db";
import { describeDatabase, resolveDatabaseConfig } from "@/server/db/config";
import { copyAllData } from "@/server/db/copy";
import { getFileStore, openFolder } from "@/server/file-store";
import { doNothing } from "@/shared/nothing";

import { runScript } from "./run-script";

function defaultTarget(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}`;
  return path.resolve("backups", `wedding-planner-${stamp}.db`);
}

async function main() {
  const target = path.resolve(process.argv[2] ?? defaultTarget());
  if (fs.existsSync(target)) throw new Error(`${target} already exists; choose another file name.`);

  const sourceConfig = resolveDatabaseConfig();
  if (sourceConfig.dialect === "sqlite" && path.resolve(sourceConfig.location) === target) {
    throw new Error("The backup file cannot be the database itself.");
  }
  console.log(`Backing up ${describeDatabase(sourceConfig)}\n        to ${target}`);

  const source = createDb(sourceConfig);
  const backup = createDb({ dialect: "sqlite", location: target });
  try {
    const { error } = await migrateToLatest(backup, "sqlite");
    throwIfFailed(error);
    await copyAllData(source, backup, "sqlite", console.log);
    const { copied, missing } = await copyFiles(backup, getFileStore(), openFolder(filesFolder(target)));
    console.log(`  ${"receipt files".padEnd(15)} ${copied}`);
    await backup.destroy();
    // Guest details and password hashes: readable by this user only.
    fs.chmodSync(target, 0o600);
    if (missing.length) {
      console.error(
        `\nThe data is saved, but ${missing.length} receipt file(s) could not be found: ${missing.join(", ")}.\n` +
          "To back up production's files, put the Blob store's variables in .env.local (vercel env pull) and run this again.",
      );
      process.exitCode = 1;
      return;
    }
    console.log("Done.");
  } catch (error) {
    await backup.destroy();
    fs.rmSync(target, { force: true });
    fs.rmSync(filesFolder(target), { recursive: true, force: true });
    for (const suffix of ["-wal", "-shm"]) fs.rmSync(`${target}${suffix}`, { force: true });
    throw error;
  } finally {
    await source.destroy();
    await backup.destroy().catch(doNothing);
  }
}

runScript(main);
