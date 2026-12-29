/** Databases from before there were ceremonies. */
import { sql } from "kysely";
import { beforeEach, describe, expect, it } from "vitest";
import { signIn } from "../support/accounts";
import { withOldDatabase } from "../support/databases";

beforeEach(signIn);

describe("migration", () => {
  it("adds the columns to an existing database and puts the couple and godparents at both ceremonies", async () => {
    // A separate SQLite file migrated in two steps, like a live database.
    if (process.env.TEST_DATABASE_URL) return;
    await withOldDatabase("2026_12_17_0005_event_venue", async ({ db, finish }) => {
      await sql`INSERT INTO venues (name) VALUES ('Hall')`.execute(db);
      await sql`INSERT INTO event_details (event_date, venue_id) VALUES ('2027-09-11', 1)`.execute(db);
      for (const [name, type, side] of [
        ["Maria", "bride", "none"],
        ["Andrei", "groom", "none"],
        ["Nașul", "godparent", "bride"],
        ["Ioana", "friend", "bride"],
      ]) {
        await sql`INSERT INTO guests (name, guest_type, guest_side, menu_type) VALUES (${name}, ${type}, ${side}, 'standard')`.execute(
          db,
        );
      }
      await finish();

      const guests = await db
        .selectFrom("guests")
        .select(["name", "attends_church", "attends_city_hall"])
        .orderBy("id")
        .execute();
      expect(
        guests.map((guest) => [guest.name, Boolean(guest.attends_church), Boolean(guest.attends_city_hall)]),
      ).toEqual([
        ["Maria", true, true],
        ["Andrei", true, true],
        ["Nașul", true, true],
        ["Ioana", false, false],
      ]);
      expect((await db.selectFrom("venues").select("venue_type").executeTakeFirstOrThrow()).venue_type).toBe(
        "restaurant",
      );
      expect(
        await db
          .selectFrom("event_details")
          .select(["venue_id", "church_venue_id", "city_hall_date"])
          .executeTakeFirstOrThrow(),
      ).toEqual({
        venue_id: 1,
        church_venue_id: null,
        city_hall_date: null,
      });
    });
  });

  it("ticks both halves of a pair that were ticked differently", async () => {
    if (process.env.TEST_DATABASE_URL) return;
    await withOldDatabase("2026_12_17_0006_ceremonies", async ({ db, finish }) => {
      const insert = (name: string, church: number, hall: number, partner: number | null) =>
        sql`INSERT INTO guests (name, guest_type, guest_side, menu_type, attends_church, attends_city_hall, partner_id, plus_one)
            VALUES (${name}, 'friend', 'bride', 'standard', ${church}, ${hall}, ${partner}, ${partner ? 1 : 0})`.execute(
          db,
        );
      await insert("Ana", 0, 1, null); // id 1, plus-one of Dan
      await insert("Dan", 1, 0, 1); // id 2
      await insert("Ioana", 1, 0, null); // id 3, alone
      await insert("Radu", 0, 0, null); // id 4, plus-one of Vlad
      await insert("Vlad", 0, 0, 4); // id 5
      await finish();
      const rows = await db
        .selectFrom("guests")
        .select(["name", "attends_church", "attends_city_hall"])
        .orderBy("id")
        .execute();
      expect(rows.map((row) => [row.name, Number(row.attends_church), Number(row.attends_city_hall)])).toEqual([
        ["Ana", 1, 1],
        ["Dan", 1, 1],
        ["Ioana", 1, 0],
        ["Radu", 0, 0],
        ["Vlad", 0, 0],
      ]);
    });
  });

  it("ticks godparents unticked before for both ceremonies", async () => {
    if (process.env.TEST_DATABASE_URL) return;
    await withOldDatabase("2026_12_17_0007_ceremony_pairs_and_answers", async ({ db, finish }) => {
      await sql`INSERT INTO guests (name, guest_type, guest_side, menu_type, attends_church, attends_city_hall) VALUES ('Nașul', 'godparent', 'bride', 'standard', 1, 0), ('Ioana', 'friend', 'bride', 'standard', 0, 0)`.execute(
        db,
      );
      await finish();
      const rows = await db
        .selectFrom("guests")
        .select(["name", "attends_church", "attends_city_hall"])
        .orderBy("id")
        .execute();
      expect(rows.map((row) => [row.name, Number(row.attends_church), Number(row.attends_city_hall)])).toEqual([
        ["Nașul", 1, 1],
        ["Ioana", 0, 0],
      ]);
    });
  });
});
