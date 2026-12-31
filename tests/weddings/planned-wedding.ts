/** Two weddings in one database: everything one of them can hold, and all its rows as the database has them. */
import { type Kysely } from "kysely";
import { getDb } from "@/server/db";
import { EVENT_TABLES, acrossEvents } from "@/server/db/event-scope";
import { ok, at } from "../support/api";

export const OTHER = "other-couple";
export const PDF = Buffer.from("%PDF-1.7 a contract");
export const guestBody = (name: string, extra: object = {}) => ({
  name,
  guest_type: "friend",
  guest_side: "bride",
  menu_type: "standard",
  ...extra,
});
export const paid = [{ paid_on: "2026-12-01", amount: 100, currency: "RON", note: null }];
export async function upload(venueId: number) {
  const { id } = await ok("files", "POST", {
    body: {
      item_table: "venues",
      item_id: venueId,
      file_name: "Contract Lac.pdf",
      content_type: "application/pdf",
      size: PDF.length,
    },
  });
  const { PUT } = await import("@/app/api/v1/attachments/[id]/content/route");
  await PUT(new Request("http://test.local/", { method: "PUT", body: PDF }), {
    params: Promise.resolve({ id: String(id) }),
  });
  return ok("fileComplete", "POST", at(id));
}
/** One of everything a wedding can hold, made through the API. Everything carries the word "Lac". */
export async function planWedding() {
  const table = await ok("tables", "POST", { body: { table_type: "guests", name: "Lac table" } });
  const party = await ok("tables", "POST", { body: { table_type: "wedding_party" } });
  const bride = await ok("guests", "POST", {
    body: guestBody("Maria Lac", {
      guest_type: "bride",
      guest_side: "none",
      plus_one: true,
      partner: { name: "Ion Lac", menu_type: "standard" },
    }),
  });
  const guest = await ok("guests", "POST", {
    body: guestBody("Ana Lac", { table_id: table.id, children_count: 1 }),
  });
  const venue = await ok("venues", "POST", {
    body: { name: "Casa Lac", venue_type: "restaurant", price_menu_standard: 90, payments: paid },
  });
  const attire = await ok("attires", "POST", {
    body: { attire_type: "bride", description: "Lac dress", price: 10, payments: paid },
  });
  const decoration = await ok("decorations", "POST", {
    body: { name: "Lac candles", decoration_type: "candles" },
  });
  const entertainment = await ok("entertainments", "POST", { body: { type: "music", description: "Lac band" } });
  const photoVideo = await ok("photoVideos", "POST", { body: { type: "photography", description: "Lac photos" } });
  const otherExpense = await ok("otherExpenses", "POST", { body: { name: "Lac rings" } });
  const task = await ok("tasks", "POST", { body: { title: "Call Lac" } });
  const dayMoment = await ok("dayMoments", "POST", { body: { time: "21:00", title: "Lac dance" } });
  const file = await upload(venue.id);
  await ok("event", "PUT", {
    body: {
      event_date: "2099-09-11",
      event_time: "17:00",
      venue_id: venue.id,
      church_venue_id: null,
      church_date: null,
      church_time: null,
      city_hall_venue_id: null,
      city_hall_date: null,
      city_hall_time: null,
    },
  });
  await ok("palette", "PUT", { body: { palette: "blue" } });
  await ok("look", "PUT", { body: { look: "leaves" } });
  await ok("lettering", "PUT", { body: { lettering: "script" } });
  await ok("material", "PUT", { body: { material: "watercolour" } });
  await ok("budget", "PUT", { body: { amount: 71_000, currency: "EUR" } });
  await ok("invitation", "PUT", { body: { design: "wreath", names: "Maria & Ion Lac", message: null } });
  await ok("room", "PUT", { body: { width: 31, length: 17 } });
  const { feature } = await ok("roomFeatures", "POST", {
    body: { kind: "bar", label: "Lac bar", x: 1, y: 1, width: 1, length: 1 },
  });
  return {
    table,
    party,
    bride,
    guest,
    venue,
    attire,
    decoration,
    entertainment,
    photoVideo,
    otherExpense,
    task,
    dayMoment,
    file,
    feature,
  };
}
/** Every planning row of a wedding, straight from the database. */
export async function rowsOf(eventId: number) {
  const db = acrossEvents(await getDb()) as unknown as Kysely<Record<string, { id: number; event_id: number }>>;
  const out: Record<string, unknown[]> = {};
  for (const table of EVENT_TABLES)
    out[table] = await db.selectFrom(table).selectAll().where("event_id", "=", eventId).orderBy("id").execute();
  return out;
}
