import { expect, it } from "vitest";

import { getDb, getDialect, migrateToLatest } from "@/server/db";

it("migrates a database that another branch's preview has already changed", async () => {
  const db = await getDb();
  const names = db.withTables<{ kysely_migration: { name: string; timestamp: string } }>();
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
