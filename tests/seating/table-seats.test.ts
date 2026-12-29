/**
 * Guest tables are one type with 2 to 15 seats. Older databases had
 * "guests_8" and "guests_10" tables: the migration keeps their seats, and
 * rewrites the change history so Undo never brings an old type back.
 */

import { describe, expect, it } from "vitest";
import { withOldDatabase } from "../support/databases";

describe("guest table type migration", () => {
  it("turns 8 and 10 seat tables into guest tables with the same seats, history included, and undoes it", async () => {
    await withOldDatabase("2026_12_18_0006_decor_categories", async ({ db, migrateTo, undoLast }) => {
      await db
        .insertInto("tables")
        .values([
          { table_type: "guests_8", capacity: 8 },
          { table_type: "guests_10", capacity: 10 },
          { table_type: "parents", capacity: 4 },
        ])
        .execute();
      const rows = (type: string) =>
        JSON.stringify([{ table: "tables", id: 1, row: { id: 1, table_type: type, capacity: 8 } }]);
      await db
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
        (await db.selectFrom("tables").select(["table_type", "capacity"]).orderBy("id").execute()) as unknown[];
      const history = async () =>
        db.selectFrom("audit_log").select(["before_rows", "after_rows"]).executeTakeFirstOrThrow();

      await migrateTo("2026_12_19_0001_one_guest_table_type");
      expect(await tables()).toEqual([
        { table_type: "guests", capacity: 8 },
        { table_type: "guests", capacity: 10 },
        { table_type: "parents", capacity: 4 },
      ]);
      expect(await history()).toEqual({ before_rows: rows("guests"), after_rows: rows("guests") });

      await undoLast();
      expect(await tables()).toEqual([
        { table_type: "guests_8", capacity: 8 },
        { table_type: "guests_10", capacity: 10 },
        { table_type: "parents", capacity: 4 },
      ]);
    });
  });
});

describe("wedding party seating migration", () => {
  it("seats the couple and godparents left without a table at the wedding party table", async () => {
    await withOldDatabase("2026_12_19_0001_one_guest_table_type", async ({ db, migrateTo }) => {
      await db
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
      await db
        .insertInto("guests")
        .values([
          guest("Maria", "bride", null),
          guest("Ion", "groom", null),
          guest("Nașa", "godparent", null),
          guest("Ana", "friend", null),
          guest("Dan", "friend", 1),
        ])
        .execute();

      await migrateTo("2026_12_19_0002_seat_wedding_party");
      expect(await db.selectFrom("guests").select(["name", "table_id"]).orderBy("id").execute()).toEqual([
        { name: "Maria", table_id: 2 },
        { name: "Ion", table_id: 2 },
        { name: "Nașa", table_id: 2 },
        { name: "Ana", table_id: null },
        { name: "Dan", table_id: 1 },
      ]);
    });
  });
});
