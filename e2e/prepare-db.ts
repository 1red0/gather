/**
 * Gives the end-to-end tests a fresh database with one login account.
 * Runs before the server starts (see the webServer command in
 * playwright.config.ts). The SQLite file is deleted and created again,
 * then filled with the made-up guests below. No real data is ever used.
 */
import fs from "node:fs";
import path from "node:path";

import { runAs } from "@/server/actor";
import { hashPassword } from "@/server/auth/password";
import { createUser } from "@/server/auth/new-accounts";
import { createDb, migrateToLatest } from "@/server/db";
import { guestCreateSchema } from "@/shared/domain/schemas/guests";
import { createGuest } from "@/features/guests/server/create-guest";
import { describeDatabase, resolveDatabaseConfig } from "@/server/db/config";
import { FIRST_EVENT_ID } from "@/server/db/first-event";

import { MOCK_GUESTS } from "./mock-data";
import { E2E_MASTER, E2E_SETTINGS_USERS, E2E_USER, E2E_VIEWER } from "./user";

async function main() {
  const config = resolveDatabaseConfig();
  if (config.dialect !== "sqlite") throw new Error("The end-to-end tests use their own SQLite file.");
  for (const suffix of ["", "-wal", "-shm"]) fs.rmSync(config.location + suffix, { force: true });
  fs.rmSync(process.env.ATTACHMENTS_DIR || "data/e2e/attachments", { recursive: true, force: true });
  fs.mkdirSync(path.dirname(config.location), { recursive: true });
  const db = createDb(config);
  try {
    const { error } = await migrateToLatest(db, config.dialect);
    if (error) throw new Error("The migrations failed", { cause: error });
    await createUser(db, E2E_USER.username, E2E_USER.password);
    await createUser(db, E2E_VIEWER.username, E2E_VIEWER.password, { role: "viewer" });
    for (const user of E2E_SETTINGS_USERS) await createUser(db, user.username, user.password, { role: "viewer" });
    await db
      .insertInto("users")
      .values({
        username: E2E_MASTER.username,
        password_hash: await hashPassword(E2E_MASTER.password),
        created_at: Date.now(),
        master: 1,
      })
      .execute();
    await runAs({ userId: null, name: "system", eventId: FIRST_EVENT_ID }, async () => {
      for (const guest of MOCK_GUESTS) await createGuest(db, guestCreateSchema.parse(guest));
    });
    console.log(`E2E database ready: ${describeDatabase(config)}`);
  } finally {
    await db.destroy();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
