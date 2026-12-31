/** Links from before it was kept whether they were sent. */
import { sql } from "kysely";
import { expect, it } from "vitest";
import { withOldDatabase } from "../support/databases";

it("takes the links already made for sent, for whoever shares one too", async () => {
  // A separate SQLite file migrated in two steps, like a live database.
  if (process.env.TEST_DATABASE_URL) return;
  await withOldDatabase("2027_01_10_cancelled_weddings", async ({ db, finish }) => {
    await sql`INSERT INTO events (name, created_at) VALUES ('W', 1)`.execute(db);
    const add = (name: string, token: string | null, partner: number | null) =>
      sql`INSERT INTO guests (event_id, name, guest_type, guest_side, menu_type, rsvp_token, partner_id)
        VALUES (1, ${name}, 'friend', 'bride', 'standard', ${token}, ${partner})`.execute(db);
    await add("Ana", "token", null);
    await add("Dan", null, 1);
    await add("Ion", null, null);
    await finish();
    const guests = await db.selectFrom("guests").select(["name", "rsvp_sent"]).orderBy("id").execute();
    expect(guests.map((guest) => [guest.name, Boolean(guest.rsvp_sent)])).toEqual([
      ["Ana", true],
      ["Dan", true],
      ["Ion", false],
    ]);
  });
});
