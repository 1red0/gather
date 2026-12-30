/** Answers from before it was kept whether they came through the link. */
import { sql } from "kysely";
import { expect, it } from "vitest";
import { withOldDatabase } from "../support/databases";

it("takes the answers of guests without a link for the couple's", async () => {
  // A separate SQLite file migrated in two steps, like a live database.
  if (process.env.TEST_DATABASE_URL) return;
  await withOldDatabase("2027_01_03_invite_names", async ({ db, finish }) => {
    await sql`INSERT INTO events (name, created_at) VALUES ('W', 1)`.execute(db);
    const add = (name: string, token: string | null, partner: number | null, at: number | null) =>
      sql`INSERT INTO guests (event_id, name, guest_type, guest_side, menu_type, rsvp_token, partner_id, rsvp_responded_at)
        VALUES (1, ${name}, 'friend', 'bride', 'standard', ${token}, ${partner}, ${at})`.execute(db);
    await add("Ana", "token", null, 5);
    await add("Dan", null, 1, 5);
    await add("Ion", null, null, 5);
    await add("Eva", "other", null, null);
    await finish();
    const guests = await db.selectFrom("guests").select(["name", "rsvp_by_link"]).orderBy("id").execute();
    expect(guests.map((guest) => [guest.name, Boolean(guest.rsvp_by_link)])).toEqual([
      ["Ana", true],
      ["Dan", true],
      ["Ion", false],
      ["Eva", false],
    ]);
  });
});
