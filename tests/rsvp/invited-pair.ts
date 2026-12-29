/**
 * On an RSVP link each person invited answers for themselves: both come, one
 * of them (alone, or with another plus-one named there), or nobody. The one
 * who stays home is unlinked and marked "no", but stays on the link.
 */
import { expect } from "vitest";
import { call } from "../support/api";
import { type Rec, linkFor } from "../support/guests";

export const plusOne = (name: string) => ({ name, menu_type: "standard" });
/** Dan Ion brings Ioana Ion (added by the couple), both at a table and invited to church. */
export async function setUp() {
  const church = (await call("venues", "POST", { body: { name: "St. Nicholas", venue_type: "church" } })).body as Rec;
  await call("event", "PUT", {
    body: {
      event_date: null,
      event_time: null,
      venue_id: null,
      church_venue_id: church.id,
      church_date: null,
      church_time: "13:00",
      city_hall_venue_id: null,
      city_hall_date: null,
      city_hall_time: null,
    },
  });
  const table = (await call("tables", "POST", { body: { table_type: "guests" } })).body as Rec;
  const created = await call("guests", "POST", {
    body: {
      name: "Dan Ion",
      guest_side: "bride",
      guest_type: "friend",
      menu_type: "standard",
      table_id: table.id,
      attends_church: true,
      plus_one: true,
      partner: { name: "Ioana Ion", menu_type: "vegetarian" },
    },
  });
  expect(created.status, JSON.stringify(created.body)).toBe(200);
  const dan = created.body as Rec;
  const ioanaId = dan.partner_id as number;
  return { dan: dan.id, ioana: ioanaId, table: table.id, token: await linkFor(dan.id) };
}
