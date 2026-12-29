/**
 * Guest tables are one type with 2 to 15 seats. Older databases had
 * "guests_8" and "guests_10" tables: the migration keeps their seats, and
 * rewrites the change history so Undo never brings an old type back.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { Migrator } from "kysely/migration";
import { describe, expect, it } from "vitest";

describe("guest table type migration", () => {
  it("turns 8 and 10 seat tables into guest tables with the same seats, history included, and undoes it", async () => {
    const { createDb } = await import("@/server/db");
    const { buildMigrations } = await import("@/server/db/migrations");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wedding-migrate-"));
    const db = createDb({ dialect: "sqlite", location: path.join(dir, "old.db") }).withoutPlugins();
    const migrator = new Migrator({
      db,
      provider: { getMigrations: async () => buildMigrations("sqlite") },
      allowUnorderedMigrations: true,
    });
    try {
      expect((await migrator.migrateTo("2026_12_18_0006_decor_categories")).error).toBeUndefined();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const old = db as any;
      await old
        .insertInto("tables")
        .values([
          { table_type: "guests_8", capacity: 8 },
          { table_type: "guests_10", capacity: 10 },
          { table_type: "parents", capacity: 4 },
        ])
        .execute();
      const rows = (type: string) =>
        JSON.stringify([{ table: "tables", id: 1, row: { id: 1, table_type: type, capacity: 8 } }]);
      await old
        .insertInto("audit_log")
        .values({
          at: 1,
          actor: "Ana",
          action: "update",
          entity: "tables",
          entity_id: 1,
          summary: "Edited table 1",
          before_rows: rows("guests_8"),
          after_rows: rows("guests_10"),
        })
        .execute();
      const tables = async () =>
        (await old.selectFrom("tables").select(["table_type", "capacity"]).orderBy("id").execute()) as unknown[];
      const history = async () =>
        old.selectFrom("audit_log").select(["before_rows", "after_rows"]).executeTakeFirstOrThrow();

      expect((await migrator.migrateTo("2026_12_19_0001_one_guest_table_type")).error).toBeUndefined();
      expect(await tables()).toEqual([
        { table_type: "guests", capacity: 8 },
        { table_type: "guests", capacity: 10 },
        { table_type: "parents", capacity: 4 },
      ]);
      expect(await history()).toEqual({ before_rows: rows("guests"), after_rows: rows("guests") });

      expect((await migrator.migrateDown()).error).toBeUndefined();
      expect(await tables()).toEqual([
        { table_type: "guests_8", capacity: 8 },
        { table_type: "guests_10", capacity: 10 },
        { table_type: "parents", capacity: 4 },
      ]);
    } finally {
      await db.destroy();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("wedding party seating migration", () => {
  it("seats the couple and godparents left without a table at the wedding party table", async () => {
    const { createDb } = await import("@/server/db");
    const { buildMigrations } = await import("@/server/db/migrations");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wedding-migrate-"));
    const db = createDb({ dialect: "sqlite", location: path.join(dir, "old.db") }).withoutPlugins();
    const migrator = new Migrator({
      db,
      provider: { getMigrations: async () => buildMigrations("sqlite") },
      allowUnorderedMigrations: true,
    });
    try {
      expect((await migrator.migrateTo("2026_12_19_0001_one_guest_table_type")).error).toBeUndefined();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const old = db as any;
      await old
        .insertInto("tables")
        .values([
          { table_type: "guests", capacity: 10 },
          { table_type: "wedding_party", capacity: 4 },
        ])
        .execute();
      const guest = (name: string, guest_type: string, table_id: number | null) => ({
        name,
        guest_type,
        guest_side: guest_type === "godparent" ? "bride" : "none",
        menu_type: "standard",
        table_id,
      });
      await old
        .insertInto("guests")
        .values([
          guest("Maria", "bride", null),
          guest("Ion", "groom", null),
          guest("Nașa", "godparent", null),
          guest("Ana", "friend", null),
          guest("Dan", "friend", 1),
        ])
        .execute();

      expect((await migrator.migrateTo("2026_12_19_0002_seat_wedding_party")).error).toBeUndefined();
      expect(await old.selectFrom("guests").select(["name", "table_id"]).orderBy("id").execute()).toEqual([
        { name: "Maria", table_id: 2 },
        { name: "Ion", table_id: 2 },
        { name: "Nașa", table_id: 2 },
        { name: "Ana", table_id: null },
        { name: "Dan", table_id: 1 },
      ]);
    } finally {
      await db.destroy();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
