/**
 * Several weddings in one database: nobody sees, changes or undoes anything
 * of a wedding they aren't a member of, whatever route or id they try.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { sql, type Kysely } from "kysely";
import { Migrator } from "kysely/migration";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AUDITED_TABLES } from "@/server/audit/snapshots";
import { OUTSIDE_REQUEST, runAs } from "@/server/actor";
import { createUser } from "@/server/auth/new-accounts";
import { setReceiptAccess, setRole } from "@/server/auth/memberships";
import { createDb, getDb, getDialect, migrateToLatest } from "@/server/db";
import { copyAllData } from "@/server/db/copy";
import { EVENT_TABLES, acrossEvents } from "@/server/db/event-scope";
import { buildMigrations } from "@/server/db/migrations";
import { KEEP_REMOVED_MS } from "@/features/attachments/server/purge";

import { TEST_EVENT_ID, TEST_USER, addWedding, call, cookieJar, signIn, signInAs, type Routes } from "./helpers";

const MIGRATION = "2026_12_26_0001_events";
const OTHER = "other-couple";

const r = async () => ({
  me: (await import("@/app/api/auth/me/route")) as Routes,
  password: (await import("@/app/api/auth/password/route")) as Routes,
  guests: (await import("@/app/api/v1/guests/route")) as Routes,
  guest: (await import("@/app/api/v1/guests/[id]/route")) as Routes,
  guestRsvp: (await import("@/app/api/v1/guests/[id]/rsvp/route")) as Routes,
  guestLink: (await import("@/app/api/v1/guests/[id]/rsvp-link/route")) as Routes,
  guestPartner: (await import("@/app/api/v1/guests/[id]/partner/route")) as Routes,
  guestByName: (await import("@/app/api/v1/guests/by-name/[name]/route")) as Routes,
  guestByExactName: (await import("@/app/api/v1/guests/by-exact-name/[name]/route")) as Routes,
  tables: (await import("@/app/api/v1/tables/route")) as Routes,
  table: (await import("@/app/api/v1/tables/[id]/route")) as Routes,
  tableGuests: (await import("@/app/api/v1/tables/guests/[id]/route")) as Routes,
  available: (await import("@/app/api/v1/tables/available/route")) as Routes,
  venues: (await import("@/app/api/v1/venues/route")) as Routes,
  venue: (await import("@/app/api/v1/venues/[id]/route")) as Routes,
  attires: (await import("@/app/api/v1/attires/route")) as Routes,
  attire: (await import("@/app/api/v1/attires/[id]/route")) as Routes,
  attiresByType: (await import("@/app/api/v1/attires/by-type/[type]/route")) as Routes,
  decorations: (await import("@/app/api/v1/decorations/route")) as Routes,
  decoration: (await import("@/app/api/v1/decorations/[id]/route")) as Routes,
  entertainments: (await import("@/app/api/v1/entertainments/route")) as Routes,
  entertainment: (await import("@/app/api/v1/entertainments/[id]/route")) as Routes,
  photoVideos: (await import("@/app/api/v1/photo-videos/route")) as Routes,
  photoVideo: (await import("@/app/api/v1/photo-videos/[id]/route")) as Routes,
  otherExpenses: (await import("@/app/api/v1/other-expenses/route")) as Routes,
  otherExpense: (await import("@/app/api/v1/other-expenses/[id]/route")) as Routes,
  tasks: (await import("@/app/api/v1/tasks/route")) as Routes,
  task: (await import("@/app/api/v1/tasks/[id]/route")) as Routes,
  files: (await import("@/app/api/v1/attachments/route")) as Routes,
  file: (await import("@/app/api/v1/attachments/[id]/route")) as Routes,
  content: (await import("@/app/api/v1/attachments/[id]/content/route")) as Routes,
  complete: (await import("@/app/api/v1/attachments/[id]/complete/route")) as Routes,
  event: (await import("@/app/api/v1/event/route")) as Routes,
  ceremonyGuests: (await import("@/app/api/v1/event/ceremony-guests/route")) as Routes,
  palette: (await import("@/app/api/v1/palette/route")) as Routes,
  look: (await import("@/app/api/v1/look/route")) as Routes,
  lettering: (await import("@/app/api/v1/lettering/route")) as Routes,
  material: (await import("@/app/api/v1/material/route")) as Routes,
  budget: (await import("@/app/api/v1/budget/route")) as Routes,
  invitation: (await import("@/app/api/v1/invitation/route")) as Routes,
  room: (await import("@/app/api/v1/room/route")) as Routes,
  roomTables: (await import("@/app/api/v1/room/tables/route")) as Routes,
  features: (await import("@/app/api/v1/room/features/route")) as Routes,
  feature: (await import("@/app/api/v1/room/features/[id]/route")) as Routes,
  overview: (await import("@/app/api/v1/overview/route")) as Routes,
  history: (await import("@/app/api/v1/history/route")) as Routes,
  undo: (await import("@/app/api/v1/history/[id]/undo/route")) as Routes,
  exportGuests: (await import("@/app/api/v1/export/guests/route")) as Routes,
  exportSeating: (await import("@/app/api/v1/export/seating/route")) as Routes,
  exportChildren: (await import("@/app/api/v1/export/children/route")) as Routes,
  members: (await import("@/app/api/v1/members/route")) as Routes,
  member: (await import("@/app/api/v1/members/[id]/route")) as Routes,
  rsvp: (await import("@/app/api/rsvp/[token]/route")) as Routes,
});
const at = (id: number, body?: object) => ({ params: { id: String(id) }, body });

async function ok(routes: Routes, method: keyof Routes, options?: Parameters<typeof call>[2]) {
  const result = await call(routes, method, options);
  expect(result.status, JSON.stringify(result.body)).toBe(200);
  return result.body;
}

const PDF = Buffer.from("%PDF-1.7 a contract");
const guestBody = (name: string, extra: object = {}) => ({
  name,
  guest_type: "friend",
  guest_side: "bride",
  menu_type: "standard",
  ...extra,
});
const paid = [{ paid_on: "2026-12-01", amount: 100, currency: "RON", note: null }];

async function upload(venueId: number) {
  const routes = await r();
  const { id } = await ok(routes.files, "POST", {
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
  return ok(routes.complete, "POST", at(id));
}

/** One of everything a wedding can hold, made through the API. Everything carries the word "Lac". */
async function planWedding() {
  const routes = await r();
  const table = await ok(routes.tables, "POST", { body: { table_type: "guests", name: "Lac table" } });
  const party = await ok(routes.tables, "POST", { body: { table_type: "wedding_party" } });
  const bride = await ok(routes.guests, "POST", {
    body: guestBody("Maria Lac", {
      guest_type: "bride",
      guest_side: "none",
      plus_one: true,
      partner: { name: "Ion Lac", menu_type: "standard" },
    }),
  });
  const guest = await ok(routes.guests, "POST", {
    body: guestBody("Ana Lac", { table_id: table.id, children_count: 1 }),
  });
  const venue = await ok(routes.venues, "POST", {
    body: { name: "Casa Lac", venue_type: "restaurant", price_menu_standard: 90, payments: paid },
  });
  const attire = await ok(routes.attires, "POST", {
    body: { attire_type: "bride", description: "Lac dress", price: 10, payments: paid },
  });
  const decoration = await ok(routes.decorations, "POST", {
    body: { name: "Lac candles", decoration_type: "candles" },
  });
  const entertainment = await ok(routes.entertainments, "POST", { body: { type: "music", description: "Lac band" } });
  const photoVideo = await ok(routes.photoVideos, "POST", { body: { type: "photography", description: "Lac photos" } });
  const otherExpense = await ok(routes.otherExpenses, "POST", { body: { name: "Lac rings" } });
  const task = await ok(routes.tasks, "POST", { body: { title: "Call Lac" } });
  const file = await upload(venue.id);
  await ok(routes.event, "PUT", {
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
  await ok(routes.palette, "PUT", { body: { palette: "blue" } });
  await ok(routes.look, "PUT", { body: { look: "leaves" } });
  await ok(routes.lettering, "PUT", { body: { lettering: "script" } });
  await ok(routes.material, "PUT", { body: { material: "watercolour" } });
  await ok(routes.budget, "PUT", { body: { amount: 71_000, currency: "EUR" } });
  await ok(routes.invitation, "PUT", { body: { design: "wreath", names: "Maria & Ion Lac", message: null } });
  await ok(routes.room, "PUT", { body: { width: 31, length: 17 } });
  const { feature } = await ok(routes.features, "POST", {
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
    file,
    feature,
  };
}

/** Every planning row of a wedding, straight from the database. */
async function rowsOf(eventId: number) {
  const db = acrossEvents(await getDb()) as unknown as Kysely<Record<string, { id: number; event_id: number }>>;
  const out: Record<string, unknown[]> = {};
  for (const table of EVENT_TABLES)
    out[table] = await db.selectFrom(table).selectAll().where("event_id", "=", eventId).orderBy("id").execute();
  return out;
}

describe("two weddings", () => {
  let planned: Awaited<ReturnType<typeof planWedding>>;
  let otherEvent: number;

  beforeEach(async () => {
    await signIn();
    planned = await planWedding();
    otherEvent = await addWedding("Nunta Irinei", OTHER);
    await signInAs(OTHER);
  });

  it("puts everything that is planned in the wedding of whoever plans it", async () => {
    const mine = await rowsOf(TEST_EVENT_ID);
    for (const table of EVENT_TABLES) expect(mine[table].length, table).toBeGreaterThan(0);
    expect(Object.values(await rowsOf(otherEvent)).flat()).toEqual([]);
  });

  it("shows nothing of the other wedding, in lists, reports, exports or history", async () => {
    const routes = await r();
    const lists = [
      routes.guests,
      routes.tables,
      routes.available,
      routes.venues,
      routes.attires,
      routes.decorations,
      routes.entertainments,
      routes.photoVideos,
      routes.otherExpenses,
      routes.tasks,
      routes.files,
      routes.history,
    ];
    for (const list of lists) expect(await ok(list, "GET")).toEqual([]);
    expect(await ok(routes.guestByName, "GET", { params: { name: "lac" } })).toEqual([]);
    expect(await ok(routes.attiresByType, "GET", { params: { type: "bride" } })).toEqual([]);
    expect(Object.values(await ok(routes.overview, "GET")).flat()).toEqual([]);
    for (const file of [routes.exportGuests, routes.exportSeating, routes.exportChildren])
      expect(await ok(file, "GET")).not.toContain("Lac");
    expect(await ok(routes.event, "GET")).toMatchObject({ event_date: null, venue_id: null, location_name: null });
    expect(await ok(routes.palette, "GET")).toEqual({ palette: "green" });
    expect(await ok(routes.look, "GET")).toEqual({ look: "vine-numbers" });
    expect(await ok(routes.lettering, "GET")).toEqual({ lettering: "simple" });
    expect(await ok(routes.material, "GET")).toEqual({ material: "smooth" });
    expect(await ok(routes.budget, "GET")).toEqual({ amount: null, currency: "RON" });
    expect(await ok(routes.invitation, "GET")).toEqual({
      design: null,
      names: null,
      message: null,
      suggested_names: null,
      event_date: null,
    });
    expect(await ok(routes.room, "GET")).toMatchObject({ saved: false, features: [] });
  });

  it("answers 'not found' for the other wedding's records, and leaves them as they were", async () => {
    const before = await rowsOf(TEST_EVENT_ID);
    const routes = await r();
    const { table, guest, venue, attire, decoration, entertainment, photoVideo, otherExpense, task, file, feature } =
      planned;
    const attempts: Array<[string, Routes, keyof Routes, Parameters<typeof call>[2]]> = [
      ["read guest by name", routes.guestByExactName, "GET", { params: { name: "Ana Lac" } }],
      ["list a table's guests", routes.tableGuests, "GET", at(table.id)],
      ["answer for a guest", routes.guestRsvp, "PATCH", at(guest.id, { status: "yes" })],
      ["make an RSVP link", routes.guestLink, "POST", at(guest.id)],
      ["unpair a guest", routes.guestPartner, "DELETE", at(guest.id)],
      ["open a receipt", routes.content, "GET", at(file.id)],
      ["remove a receipt", routes.file, "DELETE", at(file.id)],
      ["delete a receipt for good", routes.file, "DELETE", { ...at(file.id), query: "permanently=true" }],
      ["edit a room item", routes.feature, "PATCH", at(feature.id, { x: 2 })],
      ["delete a room item", routes.feature, "DELETE", at(feature.id)],
      ["move a table", routes.roomTables, "PUT", { body: { tables: [{ id: table.id, x: 1, y: 1 }] } }],
      [
        "add a receipt",
        routes.files,
        "POST",
        {
          body: {
            item_table: "venues",
            item_id: venue.id,
            file_name: "a.pdf",
            content_type: "application/pdf",
            size: 10,
          },
        },
      ],
    ];
    const records: Array<[string, Routes, { id: number }, object]> = [
      ["guest", routes.guest, guest, { name: "Mine" }],
      ["table", routes.table, table, { name: "Mine" }],
      ["venue", routes.venue, venue, { name: "Mine" }],
      ["attire", routes.attire, attire, { description: "Mine" }],
      ["decoration", routes.decoration, decoration, { name: "Mine" }],
      ["entertainment", routes.entertainment, entertainment, { description: "Mine" }],
      ["photo/video", routes.photoVideo, photoVideo, { description: "Mine" }],
      ["other expense", routes.otherExpense, otherExpense, { name: "Mine" }],
      ["task", routes.task, task, { title: "Mine" }],
    ];
    for (const [what, route, { id }, body] of records) {
      attempts.push(
        [`read ${what}`, route, "GET", at(id)],
        [`edit ${what}`, route, "PATCH", at(id, body)],
        [`delete ${what}`, route, "DELETE", at(id)],
      );
    }
    for (const [what, route, method, options] of attempts) {
      const result = await call(route, method, options);
      expect(result.status, `${what}: ${JSON.stringify(result.body)}`).toBe(404);
    }
    const entries = await acrossEvents(await getDb())
      .selectFrom("audit_log")
      .select("id")
      .execute();
    for (const { id } of entries) expect((await call(routes.undo, "POST", at(id))).status).toBe(404);
    // Clearing the room plan and replacing the event only reach one's own.
    await ok(routes.roomTables, "DELETE");
    await ok(routes.palette, "PUT", { body: { palette: "red" } });
    await ok(routes.room, "PUT", { body: { width: 9, length: 9 } });
    expect(await rowsOf(TEST_EVENT_ID)).toEqual(before);
  });

  it("can't point its own records at the other wedding's", async () => {
    const routes = await r();
    const mine = await ok(routes.guests, "POST", { body: guestBody("Irina") });
    const empty = {
      event_date: null,
      event_time: null,
      church_venue_id: null,
      church_date: null,
      church_time: null,
      city_hall_venue_id: null,
      city_hall_date: null,
      city_hall_time: null,
    };
    expect(
      (await call(routes.guests, "POST", { body: guestBody("Mara", { table_id: planned.table.id }) })).status,
    ).toBe(422);
    expect((await call(routes.guest, "PATCH", at(mine.id, { table_id: planned.table.id }))).status).toBe(422);
    expect((await call(routes.guestPartner, "PATCH", at(mine.id, { partner_guest_id: planned.guest.id }))).status).toBe(
      404,
    );
    expect((await call(routes.event, "PUT", { body: { ...empty, venue_id: planned.venue.id } })).status).toBe(422);
    expect(
      (await call(routes.ceremonyGuests, "PUT", { body: { ceremony: "church", guest_ids: [planned.guest.id] } }))
        .status,
    ).toBe(422);
  });

  it("has its own couple, wedding party table and table numbers, and undoes its own changes", async () => {
    const routes = await r();
    const second = await planWedding();
    expect([second.party.table_number, second.table.table_number]).toEqual([1, 2]);
    expect((await call(routes.tables, "POST", { body: { table_type: "wedding_party" } })).status).toBe(409);

    await ok(routes.guest, "PATCH", { ...at(second.guest.id), body: { name: "Ana Munte" } });
    const [entry] = await ok(routes.history, "GET");
    await ok(routes.undo, "POST", at(entry.id));
    expect(await ok(routes.guest, "GET", at(second.guest.id))).toMatchObject({
      name: "Ana Lac",
      table_id: second.table.id,
    });
    const row = await acrossEvents(await getDb())
      .selectFrom("guests")
      .select("event_id")
      .where("id", "=", second.guest.id)
      .executeTakeFirstOrThrow();
    expect(row.event_id).toBe(otherEvent);
  });

  it("keeps the wedding's id out of what the API returns", async () => {
    const routes = await r();
    const second = await planWedding();
    const answers = [
      second,
      await ok(routes.overview, "GET"),
      await ok(routes.history, "GET"),
      await ok(routes.room, "GET"),
      await ok(routes.files, "GET"),
    ];
    expect(JSON.stringify(answers)).not.toContain("event_id");
  });

  it("opens an RSVP link on the wedding it was made for", async () => {
    const routes = await r();
    await ok(routes.palette, "PUT", { body: { palette: "red" } });
    await signInAs(TEST_USER.username);
    const { token } = await ok(routes.guestLink, "POST", at(planned.guest.id));

    cookieJar.clear();
    const invitation = await ok(routes.rsvp, "GET", { params: { token } });
    expect(invitation).toMatchObject({
      palette: "blue",
      card: { design: "wreath", names: "Maria & Ion Lac" },
      guests: [{ name: "Ana Lac" }],
      event: { event_date: "2099-09-11", location_name: "Casa Lac" },
    });
    await ok(routes.rsvp, "POST", {
      params: { token },
      body: { status: "yes", plus_one: { name: "Dan Lac", menu_type: "standard" } },
    });
    expect((await call(routes.rsvp, "GET", { params: { token: "an-unknown-token-0000" } })).status).toBe(404);

    await signInAs(OTHER);
    expect(await ok(routes.guests, "GET")).toEqual([]);
    await signInAs(TEST_USER.username);
    expect((await ok(routes.guests, "GET")).map((guest: { name: string }) => guest.name)).toContain("Dan Lac");
    expect((await ok(routes.history, "GET"))[0]).toMatchObject({ actor: "RSVP link" });
  });

  it("shares the storage cap, but doesn't lose removed files to make room for the other wedding's", async () => {
    const routes = await r();
    const { venue } = await planWedding();
    vi.stubEnv("ATTACHMENTS_MAX_TOTAL_MB", String((PDF.length * 2.5) / 1024 / 1024));
    try {
      await acrossEvents(await getDb())
        .updateTable("attachments")
        .set({ removed_at: Date.now() - 2 * 60 * 60 * 1000 })
        .where("id", "=", planned.file.id)
        .execute();
      const body = {
        item_table: "venues",
        item_id: venue.id,
        file_name: "a.pdf",
        content_type: "application/pdf",
        size: PDF.length,
      };
      expect((await call(routes.files, "POST", { body })).status).toBe(409);
      // After 30 days it goes, whoever uploads next.
      await acrossEvents(await getDb())
        .updateTable("attachments")
        .set({ removed_at: Date.now() - KEEP_REMOVED_MS - 1000 })
        .where("id", "=", planned.file.id)
        .execute();
      await ok(routes.files, "POST", { body });
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("the members of a wedding", () => {
  let otherEvent: number;
  const idOf = async (username: string) =>
    (await (await getDb()).selectFrom("users").select("id").where("username", "=", username).executeTakeFirstOrThrow())
      .id;
  const join = async (username: string, eventId: number, role: "admin" | "editor" | "viewer") =>
    (await getDb())
      .insertInto("event_members")
      .values({ event_id: eventId, user_id: await idOf(username), role, created_at: Date.now() })
      .execute();
  const use = async (eventId: number | null) =>
    (await getDb()).updateTable("sessions").set({ event_id: eventId }).execute();

  beforeEach(async () => {
    await signIn();
    otherEvent = await addWedding("Nunta Irinei", OTHER);
  });

  it("are managed by its own admins only", async () => {
    const routes = await r();
    const tester = await idOf(TEST_USER.username);
    await signInAs(OTHER);
    expect((await ok(routes.members, "GET")).map((member: { username: string }) => member.username)).toEqual([OTHER]);
    for (const attempt of [
      call(routes.member, "PATCH", at(tester, { role: "viewer" })),
      call(routes.member, "DELETE", at(tester)),
    ]) {
      expect((await attempt).status).toBe(404);
    }
    await createUser(await getDb(), "nasa", TEST_USER.password, { role: "viewer", eventId: otherEvent });
    await signInAs(TEST_USER.username);
    expect((await ok(routes.members, "GET")).map(({ username }: { username: string }) => username)).toEqual([
      TEST_USER.username,
    ]);
  });

  it("can have another role and other receipts in each wedding", async () => {
    const routes = await r();
    await join(TEST_USER.username, otherEvent, "viewer");
    // Without a choice, the wedding they joined first.
    expect(await ok(routes.me, "GET")).toMatchObject({ role: "admin", receipts: "manage" });
    await ok(routes.tasks, "POST", { body: { title: "In the first" } });

    await use(otherEvent);
    expect(await ok(routes.me, "GET")).toMatchObject({ role: "viewer", receipts: "none" });
    expect(await ok(routes.tasks, "GET")).toEqual([]);
    expect((await call(routes.tasks, "POST", { body: { title: "No" } })).status).toBe(403);
    expect((await call(routes.files, "GET")).status).toBe(403);
    expect((await call(routes.members, "GET")).status).toBe(403);
  });

  it("stay in the same wedding when they change their password", async () => {
    const routes = await r();
    await join(TEST_USER.username, otherEvent, "viewer");
    await use(otherEvent);
    await ok(routes.password, "PUT", {
      body: { current_password: TEST_USER.password, new_password: "a brand new password" },
    });
    expect(await ok(routes.me, "GET")).toMatchObject({ role: "viewer" });
  });

  it("keep their account and their other wedding when they are taken out of one", async () => {
    const routes = await r();
    await createUser(await getDb(), "ana", TEST_USER.password, { role: "editor" });
    await join("ana", otherEvent, "editor");
    await signInAs("ana");
    await use(otherEvent);
    const session = new Map(cookieJar);

    await signInAs(OTHER);
    await ok(routes.member, "DELETE", at(await idOf("ana")));
    cookieJar.clear();
    session.forEach((value, name) => cookieJar.set(name, value));
    await ok(routes.tasks, "POST", { body: { title: "Back in the first" } });

    await signInAs(TEST_USER.username);
    expect((await ok(routes.tasks, "GET")).map((task: { title: string }) => task.title)).toEqual(["Back in the first"]);
  });

  it("without any wedding, an account signs in but opens no plan", async () => {
    const routes = await r();
    await (await getDb()).deleteFrom("event_members").where("event_id", "=", TEST_EVENT_ID).execute();
    await signInAs(TEST_USER.username);
    expect(await ok(routes.me, "GET")).toMatchObject({ role: "viewer", receipts: "none", wedding: null });
    for (const route of [routes.guests, routes.members]) expect((await call(route, "GET")).status).toBe(403);
  });

  it("are given access from the command line in the first wedding", async () => {
    const db = await getDb();
    const routes = await r();
    await createUser(db, "ana", TEST_USER.password);
    await setRole(db, "ana", "viewer");
    await setReceiptAccess(db, "ana", "see");
    await signInAs("ana");
    expect(await ok(routes.me, "GET")).toMatchObject({ role: "viewer", receipts: "see" });
    await expect(setRole(db, OTHER, "viewer")).rejects.toThrow(/not found/);
  });
});

describe("the guard on the database", () => {
  const as = <T>(eventId: number | undefined, work: () => Promise<T>) =>
    runAs({ userId: null, name: "test", eventId }, work);

  it("refuses planning data when no wedding is chosen", async () => {
    const db = await getDb();
    const queries: Array<() => Promise<unknown>> = [
      () => db.selectFrom("guests").selectAll().execute(),
      () => db.insertInto("tasks").values({ title: "x", due_date: null, done: 0, notes: null }).execute(),
      () => db.updateTable("tasks").set({ title: "x" }).execute(),
      () => db.deleteFrom("tasks").execute(),
      () =>
        db
          .selectFrom("users")
          .select((eb) => eb.selectFrom("guests").select("name").limit(1).as("name"))
          .execute(),
    ];
    for (const query of queries) await expect(as(undefined, query)).rejects.toThrow(/no wedding/i);
    await as(undefined, () => db.selectFrom("users").selectAll().execute());
  });

  it("covers subqueries, joins, aliases and raw conditions", async () => {
    const db = await getDb();
    const second = await addWedding("Nunta Irinei", OTHER);
    const task = (title: string) => ({ title, due_date: null, done: 0 as const, notes: null });
    await as(TEST_EVENT_ID, () =>
      db
        .insertInto("tasks")
        .values([task("a"), task("b")])
        .execute(),
    );
    await as(second, () => db.insertInto("tasks").values(task("c")).execute());

    await as(second, async () => {
      expect(await db.selectFrom("tasks as t").select("t.title").execute()).toEqual([{ title: "c" }]);
      // An "or" in raw SQL must not reach around the wedding's condition.
      expect(
        await db
          .selectFrom("tasks")
          .select("title")
          .where(sql<boolean>`title = 'a' or 1 = 1`)
          .execute(),
      ).toEqual([{ title: "c" }]);
      const joined = await db
        .selectFrom("events")
        .leftJoin("tasks", (join) => join.on(sql<boolean>`1 = 1 or 1 = 1`))
        .select("tasks.title")
        .where("events.id", "=", TEST_EVENT_ID)
        .execute();
      expect(joined).toEqual([{ title: "c" }]);
      const counted = await db
        .selectFrom("events")
        .select((eb) =>
          eb
            .selectFrom("tasks")
            .select((inner) => inner.fn.countAll().as("n"))
            .as("n"),
        )
        .where("events.id", "=", TEST_EVENT_ID)
        .executeTakeFirstOrThrow();
      expect(Number(counted.n)).toBe(1);
      await db
        .updateTable("tasks")
        .set({ title: "changed" })
        .where(sql<boolean>`title = 'a' or 1 = 1`)
        .execute();
      await db
        .deleteFrom("tasks")
        .where(sql<boolean>`title = 'a' or 1 = 1`)
        .execute();
    });
    expect(await as(TEST_EVENT_ID, () => db.selectFrom("tasks").select("title").orderBy("id").execute())).toEqual([
      { title: "a" },
      { title: "b" },
    ]);
  });

  it("refuses writes it can't keep in one wedding", async () => {
    const db = await getDb();
    const values = { title: "x", due_date: null, done: 0 as const, notes: null };
    await expect(
      as(TEST_EVENT_ID, () =>
        db
          .insertInto("tasks")
          .values(values)
          .onConflict((c) => c.column("id").doUpdateSet({ title: "x" }))
          .execute(),
      ),
    ).rejects.toThrow(/not supported/);
    await expect(
      as(TEST_EVENT_ID, () =>
        db
          .insertInto("tasks")
          .columns(["title"])
          .expression((eb) => eb.selectFrom("tasks").select("title"))
          .execute(),
      ),
    ).rejects.toThrow(/not supported/);
    await expect(
      as(TEST_EVENT_ID, () =>
        db
          .insertInto("tasks")
          .values({ ...values, event_id: 2 } as typeof values)
          .execute(),
      ),
    ).rejects.toThrow(/not supported/);
    await expect(
      as(TEST_EVENT_ID, () =>
        db
          .updateTable("tasks")
          .set({ event_id: 2 } as object)
          .execute(),
      ),
    ).rejects.toThrow(/not supported/);
  });

  it("knows every table that belongs to a wedding", async () => {
    const tables = await (await getDb()).introspection.getTables();
    const withEvent = tables
      .filter((table) => table.columns.some((column) => column.name === "event_id"))
      .map((table) => table.name);
    expect(withEvent.filter((name) => !["sessions", "event_members", "event_invites"].includes(name)).sort()).toEqual(
      [...EVENT_TABLES].sort(),
    );
    expect(EVENT_TABLES).toEqual(expect.arrayContaining([...AUDITED_TABLES]));
  });
});

describe("the events migration", () => {
  const plain = async () => acrossEvents(await getDb()) as unknown as Kysely<Record<string, Record<string, unknown>>>;

  it("moves an existing wedding and its accounts into one event, and can be taken back", async () => {
    const db = await plain();
    const {
      [MIGRATION]: migration,
      "2026_12_27_invites": invites,
      "2026_12_27_storage_limits": limits,
    } = buildMigrations(getDialect());
    await signIn();
    await planWedding();
    const before = await rowsOf(TEST_EVENT_ID);
    // They build on what this one makes, so they go first and come back last.
    await invites.down!(db);
    await limits.down!(db);
    await migration.down!(db);
    try {
      await db.deleteFrom("users").execute();
      for (const [username, role, receipts] of [
        ["mihai", "editor", "see"],
        ["andrei", "admin", "none"],
        ["nasii", "viewer", "none"],
      ]) {
        await db.insertInto("users").values({ username, password_hash: "x", created_at: 1, role, receipts }).execute();
      }
    } finally {
      await migration.up(db);
      await limits.up(db);
      await invites.up(db);
    }

    expect(await rowsOf(TEST_EVENT_ID)).toEqual(before);
    const [event, ...rest] = await db.selectFrom("events").selectAll().execute();
    expect(rest).toEqual([]);
    expect(event).toMatchObject({ id: TEST_EVENT_ID, name: "Nunta" });
    const members = await db
      .selectFrom("event_members")
      .innerJoin("users", "users.id", "event_members.user_id")
      .select(["users.id", "username", "event_id", "event_members.role", "event_members.receipts"])
      .orderBy("event_members.id")
      .execute();
    expect(members).toEqual([
      expect.objectContaining({ username: "mihai", event_id: TEST_EVENT_ID, role: "editor", receipts: "see" }),
      expect.objectContaining({ username: "andrei", event_id: TEST_EVENT_ID, role: "admin", receipts: "none" }),
      expect.objectContaining({ username: "nasii", event_id: TEST_EVENT_ID, role: "viewer", receipts: "none" }),
    ]);
    expect(event.created_by).toBe(members[1].id);
    // The next wedding gets a free id.
    expect(await addWedding("Nunta Irinei", OTHER)).toBeGreaterThan(TEST_EVENT_ID);
  });

  it("puts what the release before it still writes in that first wedding", async () => {
    const db = await plain();
    await db.insertInto("tasks").values({ title: "From the old release", done: 0 }).execute();
    expect((await rowsOf(TEST_EVENT_ID)).tasks).toHaveLength(1);
  });

  it("leaves changes made before it possible to undo", async () => {
    const routes = await r();
    await signIn();
    const { id } = await ok(routes.tasks, "POST", { body: { title: "Old" } });
    await ok(routes.task, "PATCH", at(id, { title: "New" }));
    const [entry] = await ok(routes.history, "GET");
    // As the old release writes it once the column is there: with the column in it.
    const db = await plain();
    const withEvent = (rows: unknown) =>
      JSON.stringify(
        (JSON.parse(String(rows)) as Array<{ row: object }>).map((snap) => ({
          ...snap,
          row: { ...snap.row, event_id: 1 },
        })),
      );
    const stored = await db.selectFrom("audit_log").selectAll().where("id", "=", entry.id).executeTakeFirstOrThrow();
    await db
      .updateTable("audit_log")
      .set({ before_rows: withEvent(stored.before_rows), after_rows: withEvent(stored.after_rows) })
      .where("id", "=", entry.id)
      .execute();
    await ok(routes.undo, "POST", at(entry.id));
    expect(await ok(routes.task, "GET", at(id))).toMatchObject({ title: "Old" });
  });
});

describe("backups", () => {
  async function withFile<T>(work: (file: ReturnType<typeof createDb>) => Promise<T>): Promise<T> {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gather-events-"));
    const file = createDb({ dialect: "sqlite", location: path.join(dir, "backup.db") });
    try {
      return await work(file);
    } finally {
      await file.destroy();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  it("keep every wedding and its members, whichever is open", async () => {
    await signIn();
    await planWedding();
    const other = await addWedding("Nunta Irinei", OTHER);
    await signInAs(OTHER);
    await planWedding();
    const before = [await rowsOf(TEST_EVENT_ID), await rowsOf(other)];
    await withFile(async (backup) => {
      expect((await migrateToLatest(backup, "sqlite")).error).toBeUndefined();
      const db = await getDb();
      await runAs({ userId: null, name: "script" }, async () => {
        await copyAllData(db, backup, "sqlite");
        await acrossEvents(db).deleteFrom("tasks").execute();
        await copyAllData(backup, db, getDialect());
      });
    });
    expect([await rowsOf(TEST_EVENT_ID), await rowsOf(other)]).toEqual(before);
    await signInAs(OTHER);
    expect(await ok((await r()).tasks, "GET")).toHaveLength(1);
  });

  it("of a database from before this release can be restored", async () => {
    await withFile(async (old) => {
      const migrator = new Migrator({
        db: old.withoutPlugins(),
        provider: { getMigrations: async () => buildMigrations("sqlite") },
        allowUnorderedMigrations: true,
      });
      expect((await migrator.migrateTo("2026_12_24_0001_drinks_final_price")).error).toBeUndefined();
      const source = old.withoutPlugins() as unknown as Kysely<Record<string, Record<string, unknown>>>;
      const { hashPassword } = await import("@/server/auth/password");
      await source
        .insertInto("users")
        .values({
          username: "andrei",
          password_hash: await hashPassword(TEST_USER.password),
          created_at: 1,
          role: "admin",
        })
        .execute();
      await source.insertInto("tasks").values({ title: "Call the band", done: 0 }).execute();
      // Copied as `pnpm db:backup` does: the source is only read, not migrated.
      await copyAllData(old, await getDb(), getDialect());
    });
    expect(await (await getDb()).selectFrom("users").select("username").where("master", "=", 1).execute()).toEqual([
      { username: "andrei" },
    ]);
    await signInAs("andrei");
    const routes = await r();
    expect((await ok(routes.tasks, "GET")).map((task: { title: string }) => task.title)).toEqual(["Call the band"]);
    expect(await ok(routes.me, "GET")).toMatchObject({ role: "admin" });
    expect(OUTSIDE_REQUEST.eventId).toBe(TEST_EVENT_ID);
  });
});
