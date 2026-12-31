/**
 * Two weddings in one database: nobody sees, changes or undoes anything
 * of a wedding they aren't a member of, whatever route or id they try.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/server/db";
import { EVENT_TABLES, acrossEvents } from "@/server/db/event-scope";
import { KEEP_REMOVED_MS } from "@/features/attachments/server/purge";
import { call, ok, at, cookieJar, type Method, type CallOptions } from "../support/api";
import type { RouteName } from "../support/routes";
import { TEST_USER, TEST_EVENT_ID, signIn, signInAs, addWedding } from "../support/accounts";
import { OTHER, PDF, guestBody, planWedding, rowsOf } from "./planned-wedding";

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
    for (const table of EVENT_TABLES) expect(mine[table], table).not.toHaveLength(0);
    expect(Object.values(await rowsOf(otherEvent)).flat()).toEqual([]);
  });

  it("shows nothing of the other wedding, in lists, reports, exports or history", async () => {
    const lists = [
      "guests",
      "tables",
      "availableTables",
      "venues",
      "attires",
      "decorations",
      "entertainments",
      "photoVideos",
      "otherExpenses",
      "tasks",
      "files",
      "history",
    ] as const;
    for (const list of lists) expect(await ok(list, "GET")).toEqual([]);
    expect(await ok("guestsByName", "GET", { params: { name: "lac" } })).toEqual([]);
    expect(await ok("attiresByType", "GET", { params: { type: "bride" } })).toEqual([]);
    expect(Object.values(await ok("overview", "GET")).flat()).toEqual([]);
    for (const file of ["exportGuests", "exportSeating", "exportChildren"] as const)
      expect(await ok(file, "GET")).not.toContain("Lac");
    expect(await ok("event", "GET")).toMatchObject({ event_date: null, venue_id: null, location_name: null });
    expect(await ok("palette", "GET")).toEqual({ palette: "green" });
    expect(await ok("look", "GET")).toEqual({ look: "vine-numbers" });
    expect(await ok("lettering", "GET")).toEqual({ lettering: "simple" });
    expect(await ok("material", "GET")).toEqual({ material: "smooth" });
    expect(await ok("budget", "GET")).toEqual({ amount: null, currency: "RON" });
    expect(await ok("invitation", "GET")).toEqual({
      design: null,
      names: null,
      message: null,
      phone: null,
      suggested_names: null,
      event_date: null,
    });
    expect(await ok("room", "GET")).toMatchObject({ saved: false, features: [] });
  });

  it("answers 'not found' for the other wedding's records, and leaves them as they were", async () => {
    const before = await rowsOf(TEST_EVENT_ID);
    const { table, guest, venue, attire, decoration, entertainment, photoVideo, otherExpense, task, file, feature } =
      planned;
    const attempts: Array<[string, RouteName, Method, CallOptions]> = [
      ["read guest by name", "guestsByExactName", "GET", { params: { name: "Ana Lac" } }],
      ["list a table's guests", "tableGuests", "GET", at(table.id)],
      ["answer for a guest", "guestRsvp", "PATCH", at(guest.id, { status: "yes" })],
      ["make an RSVP link", "rsvpLink", "POST", at(guest.id)],
      ["unpair a guest", "guestPartner", "DELETE", at(guest.id)],
      ["open a receipt", "fileContent", "GET", at(file.id)],
      ["remove a receipt", "file", "DELETE", at(file.id)],
      ["delete a receipt for good", "file", "DELETE", { ...at(file.id), query: "permanently=true" }],
      ["edit a room item", "roomFeature", "PATCH", at(feature.id, { x: 2 })],
      ["delete a room item", "roomFeature", "DELETE", at(feature.id)],
      ["move a table", "roomTables", "PUT", { body: { tables: [{ id: table.id, x: 1, y: 1 }] } }],
      [
        "add a receipt",
        "files",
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
    const records: Array<[string, RouteName, { id: number }, object]> = [
      ["guest", "guest", guest, { name: "Mine" }],
      ["table", "table", table, { name: "Mine" }],
      ["venue", "venue", venue, { name: "Mine" }],
      ["attire", "attire", attire, { description: "Mine" }],
      ["decoration", "decoration", decoration, { name: "Mine" }],
      ["entertainment", "entertainment", entertainment, { description: "Mine" }],
      ["photo/video", "photoVideo", photoVideo, { description: "Mine" }],
      ["other expense", "otherExpense", otherExpense, { name: "Mine" }],
      ["task", "task", task, { title: "Mine" }],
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
    for (const { id } of entries) expect((await call("undo", "POST", at(id))).status).toBe(404);
    // Clearing the room plan and replacing the event only reach one's own.
    await ok("roomTables", "DELETE");
    await ok("palette", "PUT", { body: { palette: "red" } });
    await ok("room", "PUT", { body: { width: 9, length: 9 } });
    expect(await rowsOf(TEST_EVENT_ID)).toEqual(before);
  });

  it("can't point its own records at the other wedding's", async () => {
    const mine = await ok("guests", "POST", { body: guestBody("Irina") });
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
    expect((await call("guests", "POST", { body: guestBody("Mara", { table_id: planned.table.id }) })).status).toBe(
      422,
    );
    expect((await call("guest", "PATCH", at(mine.id, { table_id: planned.table.id }))).status).toBe(422);
    expect((await call("guestPartner", "PATCH", at(mine.id, { partner_guest_id: planned.guest.id }))).status).toBe(404);
    expect((await call("event", "PUT", { body: { ...empty, venue_id: planned.venue.id } })).status).toBe(422);
    expect(
      (await call("ceremonyGuests", "PUT", { body: { ceremony: "church", guest_ids: [planned.guest.id] } })).status,
    ).toBe(422);
  });

  it("has its own couple, wedding party table and table numbers, and undoes its own changes", async () => {
    const second = await planWedding();
    expect([second.party.table_number, second.table.table_number]).toEqual([1, 2]);
    expect((await call("tables", "POST", { body: { table_type: "wedding_party" } })).status).toBe(409);

    await ok("guest", "PATCH", { ...at(second.guest.id), body: { name: "Ana Munte" } });
    const [entry] = await ok("history", "GET");
    await ok("undo", "POST", at(entry.id));
    expect(await ok("guest", "GET", at(second.guest.id))).toMatchObject({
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
    const second = await planWedding();
    const answers = [
      second,
      await ok("overview", "GET"),
      await ok("history", "GET"),
      await ok("room", "GET"),
      await ok("files", "GET"),
    ];
    expect(JSON.stringify(answers)).not.toContain("event_id");
  });

  it("opens an RSVP link on the wedding it was made for", async () => {
    await ok("palette", "PUT", { body: { palette: "red" } });
    await signInAs(TEST_USER.username);
    const { token } = await ok("rsvpLink", "POST", at(planned.guest.id));

    cookieJar.clear();
    const invitation = await ok("publicRsvp", "GET", { params: { token } });
    expect(invitation).toMatchObject({
      palette: "blue",
      card: { design: "wreath", names: "Maria & Ion Lac" },
      guests: [{ name: "Ana Lac" }],
      event: { event_date: "2099-09-11", location_name: "Casa Lac" },
    });
    await ok("publicRsvp", "POST", {
      params: { token },
      body: { status: "yes", plus_one: { name: "Dan Lac", menu_type: "standard" } },
    });
    expect((await call("publicRsvp", "GET", { params: { token: "an-unknown-token-0000" } })).status).toBe(404);

    await signInAs(OTHER);
    expect(await ok("guests", "GET")).toEqual([]);
    await signInAs(TEST_USER.username);
    expect((await ok("guests", "GET")).map((guest: { name: string }) => guest.name)).toContain("Dan Lac");
    expect((await ok("history", "GET"))[0]).toMatchObject({ actor: "RSVP link" });
  });

  it("shares the storage cap, but doesn't lose removed files to make room for the other wedding's", async () => {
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
      expect((await call("files", "POST", { body })).status).toBe(409);
      // After 30 days it goes, whoever uploads next.
      await acrossEvents(await getDb())
        .updateTable("attachments")
        .set({ removed_at: Date.now() - KEEP_REMOVED_MS - 1000 })
        .where("id", "=", planned.file.id)
        .execute();
      await ok("files", "POST", { body });
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
