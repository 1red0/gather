import { expect, it } from "vitest";

import { getDb, getDialect, migrateToLatest } from "@/server/db";
import { buildMigrations } from "@/server/db/migrations";

it("migrates a database that another branch's preview has already changed", async () => {
  const db = await getDb();
  const names = db.$extendTables<{ kysely_migration: { name: string; timestamp: string } }>();
  await names
    .insertInto("kysely_migration")
    .values({ name: "2099_01_01_0001_other_branch", timestamp: "2099-01-01" })
    .execute();
  try {
    expect((await migrateToLatest(db, getDialect())).error).toBeUndefined();
  } finally {
    await names.deleteFrom("kysely_migration").where("name", "=", "2099_01_01_0001_other_branch").execute();
  }
});

it("runs every migration in the folder, under its file's name", () => {
  const files = Object.keys(import.meta.glob("../../src/server/db/migrations/2*.ts"));
  const names = files.map((file) => file.replace(/^.*\/|\.ts$/g, ""));
  expect(Object.keys(buildMigrations("sqlite")).sort()).toEqual(names.sort());
});
