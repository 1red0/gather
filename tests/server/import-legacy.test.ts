/** Bringing over the Python version's database: what its rows become, and that nothing is half written. */
import BetterSqlite3 from "better-sqlite3";
import { describe, expect, it } from "vitest";

import { runAs } from "@/server/actor";
import { firstEventId } from "@/server/auth/memberships";
import { getDb, getDialect } from "@/server/db";
import { itemAt } from "@/shared/item-at";

import { convert, type LegacyData } from "../../scripts/legacy/convert";
import { writeLegacy } from "../../scripts/legacy/write";

/** An old database with these tables, without the ones that version didn't have. */
function legacyDatabase(tables: Record<string, Array<Record<string, string | number | null>>>) {
  const db = new BetterSqlite3(":memory:");
  for (const [table, rows] of Object.entries(tables)) {
    const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
    db.exec(`CREATE TABLE ${table} (${columns.join(", ")})`);
    const insert = db.prepare(`INSERT INTO ${table} VALUES (${columns.map(() => "?").join(", ")})`);
    for (const row of rows) insert.run(columns.map((column) => row[column] ?? null));
  }
  return db;
}

const guest = (id: number, more: object = {}) => ({
  id,
  name: `Guest ${id}`,
  guest_type: "FRIEND",
  guest_side: "BRIDE",
  rsvp_status: "YES",
  menu_type: "STANDARD",
  phone: "",
  plus_one: 0,
  partner_id: null,
  table_id: null,
  ...more,
});

const OLD = {
  tables: [
    { id: 3, name: "Family", table_type: "GUESTS_8", capacity: 8 },
    { id: 5, name: null, table_type: "WEDDING_PARTY", capacity: 4 },
    { id: 9, name: "", table_type: "GUESTS_10", capacity: 10 },
  ],
  venues: [{ id: 2, name: "Manor", price_menu_standard: 350, drinks_price_mode: "PER_PERSON" }],
  guests: [guest(1, { partner_id: 2, table_id: 3 }), guest(2, { partner_id: 1, table_id: 3, plus_one: 1 })],
};

const write = async (data: LegacyData, replace = false) => {
  const db = await getDb();
  await runAs({ userId: null, name: "import", eventId: await firstEventId(db) }, () =>
    writeLegacy(db, data, { replace, dialect: getDialect() }),
  );
};
/** A table's rows, as the wedding sees them. */
const stored = async (table: "guests" | "tables" | "venues") => {
  const db = await getDb();
  return runAs({ userId: null, name: "import", eventId: await firstEventId(db) }, () =>
    db.selectFrom(table).selectAll().orderBy("id").execute(),
  );
};

describe("converting the old rows", () => {
  it("renames the enum values and numbers the tables", () => {
    const { data, problems } = convert(legacyDatabase(OLD));
    expect(problems).toEqual([]);
    expect(data.tables.map(({ id, table_number, name, table_type }) => [id, table_number, name, table_type])).toEqual([
      [3, 2, "Family", "guests"],
      [5, 1, null, "wedding_party"],
      [9, 3, null, "guests"],
    ]);
    expect(data.venues[0]).toMatchObject({ drinks_price_mode: "fixed_per_person", price_menu_standard: 350 });
    expect(data.guests[0]).toMatchObject({ guest_type: "friend", guest_side: "bride", phone: null, plus_one: 0 });
    expect(data.attires).toEqual([]);
  });

  it("names every row it can't convert", () => {
    const { problems } = convert(
      legacyDatabase({
        tables: [{ id: 1, name: null, table_type: "GUESTS_8", capacity: 40 }],
        guests: [guest(4, { menu_type: "FISH" })],
      }),
    );
    expect(problems).toEqual([
      expect.stringContaining("tables #1: a table has 2 to 15 seats, found 40"),
      'guests #4: unknown menu_type "FISH"',
    ]);
  });

  it("leaves out a table or a partner that is gone, and says so", () => {
    const { data, problems, notes } = convert(legacyDatabase({ guests: [guest(1, { partner_id: 8, table_id: 7 })] }));
    expect(data.guests[0]).toMatchObject({ partner_id: null, table_id: null });
    expect(problems).toEqual([]);
    expect(notes).toHaveLength(2);
  });
});

describe("writing them", () => {
  const { data } = convert(legacyDatabase(OLD));

  it("keeps the ids and the links between guests", async () => {
    await write(data);
    expect(await stored("tables")).toHaveLength(3);
    expect(await stored("guests")).toMatchObject([
      { id: 1, partner_id: 2, table_id: 3 },
      { id: 2, partner_id: 1, table_id: 3 },
    ]);
  });

  it("refuses to add to a wedding with data, unless told to replace it", async () => {
    await write(data);
    await expect(write(data)).rejects.toThrow("already has 6 rows");
    await write({ ...data, guests: data.guests.slice(0, 1).map((one) => ({ ...one, partner_id: null })) }, true);
    expect(await stored("guests")).toHaveLength(1);
  });

  it("writes nothing when a row is refused", async () => {
    const broken = { ...data, guests: [...data.guests, { ...itemAt(data.guests, 0), id: 3, table_id: 99 }] };
    await expect(write(broken)).rejects.toThrow();
    expect(await stored("tables")).toEqual([]);
  });
});
