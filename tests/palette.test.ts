/** The wedding's colours: saved once for everyone, shown on RSVP links and in the PDFs, and undoable. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { sql } from "kysely";
import { afterEach, describe, expect, it, vi } from "vitest";

import { COLORS, hex } from "@/shared/pdf/colors";
import { shownPalette } from "@/shared/appearance/theme";
import { loadPalette, pickPalette } from "@/shared/appearance/wedding-appearance";
import { createDb, migrateToLatest } from "@/server/db";
import { paletteColors } from "@/shared/appearance/palette";
import { getPalette, savePalette } from "@/features/event/server/appearance";

import { call, cookieJar, signIn, TEST_USER, type Routes } from "./helpers";

const routes = async () => ({
  palette: (await import("@/app/api/v1/palette/route")) as Routes,
  event: (await import("@/app/api/v1/event/route")) as Routes,
  history: (await import("@/app/api/v1/history/route")) as Routes,
  undo: (await import("@/app/api/v1/history/[id]/undo/route")) as Routes,
  login: (await import("@/app/api/auth/login/route")) as Routes,
  guests: (await import("@/app/api/v1/guests/route")) as Routes,
  rsvpLink: (await import("@/app/api/v1/guests/[id]/rsvp-link/route")) as Routes,
  rsvp: (await import("@/app/api/rsvp/[token]/route")) as Routes,
});

const NO_DETAILS = { event_date: "2027-09-11", event_time: "17:00", venue_id: null };

describe("the wedding's colours on the server", () => {
  it("start green, change for everyone and can be undone", async () => {
    const api = await routes();
    expect((await call(api.palette, "GET")).status).toBe(401);
    await signIn();
    expect((await call(api.palette, "GET")).body).toEqual({ palette: "green" });
    expect((await call(api.palette, "PUT", { body: { palette: "pink" } })).status).toBe(422);

    // Before anything about the event was filled in, then with it.
    const first = await call(api.palette, "PUT", { body: { palette: "blue" } });
    expect(first.body).toEqual({ palette: "blue", change_id: expect.any(Number) });
    const second = await call(api.palette, "PUT", { body: { palette: "red" } });
    expect((await call(api.palette, "PUT", { body: { palette: "red" } })).body.change_id).toBeNull();
    expect((await call(api.history, "GET", { query: "offset=0&limit=1" })).body[0].summary).toBe(
      "Changed the wedding colours to red",
    );

    for (const [change, back] of [
      [second, "blue"],
      [first, "green"],
    ] as const) {
      expect((await call(api.undo, "POST", { params: { id: String(change.body.change_id) } })).status).toBe(200);
      expect((await call(api.palette, "GET")).body.palette).toBe(back);
    }
  });

  it("stay when the event details are saved, and reach the sign-in and the RSVP link", async () => {
    const api = await routes();
    await signIn();
    await call(api.palette, "PUT", { body: { palette: "orange" } });
    expect((await call(api.event, "PUT", { body: NO_DETAILS })).status).toBe(200);
    expect((await call(api.palette, "GET")).body.palette).toBe("orange");

    const guest = await call(api.guests, "POST", {
      body: { name: "Ioana Pop", guest_type: "friend", guest_side: "bride", menu_type: "standard" },
    });
    const { token } = (await call(api.rsvpLink, "POST", { params: { id: String(guest.body.id) } })).body;
    cookieJar.clear();
    expect((await call(api.rsvp, "GET", { params: { token } })).body.palette).toBe("orange");
    expect((await call(api.login, "POST", { body: TEST_USER })).body.palette).toBe("orange");
  });
});

describe("a database another branch's preview already changed", () => {
  it("still gets this build's own migrations", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wedding-ahead-"));
    const db = createDb({ dialect: "sqlite", location: path.join(dir, "ahead.db") });
    try {
      expect((await migrateToLatest(db, "sqlite")).error).toBeUndefined();
      // As left by a preview with one migration more and without this one.
      await sql`INSERT INTO kysely_migration (name, timestamp) VALUES ('2099_01_01_0001_from_another_branch', '2020-01-01T00:00:00.000Z')`.execute(
        db,
      );
      await sql`DELETE FROM kysely_migration WHERE name = '2026_12_23_0001_event_palette'`.execute(db);
      await sql`ALTER TABLE event_details DROP COLUMN palette`.execute(db);

      const { error, results } = await migrateToLatest(db, "sqlite");
      expect(error).toBeUndefined();
      expect(results?.map((result) => result.migrationName)).toEqual(["2026_12_23_0001_event_palette"]);
      await savePalette(db, "red");
      expect(await getPalette(db)).toBe("red");
    } finally {
      await db.destroy();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("the wedding's colours in the browser", () => {
  afterEach(() => vi.unstubAllGlobals());

  /** A page with these cookies, and a server that answers in turn. */
  function browser(cookie: string, ...answers: Array<{ status: number; body: unknown }>) {
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("document", { cookie });
    const fetchMock = vi.fn(async () => {
      const { status, body } = answers.shift()!;
      return new Response(JSON.stringify(body), { status });
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  it("follow what is saved, in the PDFs too", async () => {
    browser("gather.palette=green", { status: 200, body: { palette: "blue" } });
    expect(COLORS.forest).toEqual(hex(paletteColors("green").forest));
    await loadPalette();
    expect(shownPalette()).toBe("blue");
    expect(COLORS.forest).toEqual(hex(paletteColors("blue").forest));
    expect(COLORS.coral).toEqual(hex(paletteColors("green").coral));
  });

  it("change before the save is answered, and a slower load doesn't undo them", async () => {
    browser(
      "gather.palette=green",
      { status: 200, body: { palette: "green" } },
      { status: 200, body: { palette: "red", change_id: 4 } },
    );
    const loading = loadPalette();
    const saving = pickPalette("red");
    expect(shownPalette()).toBe("red");
    await loading;
    expect(await saving).toBe(4);
    expect(shownPalette()).toBe("red");
  });

  it("go back when the save fails", async () => {
    browser(
      "gather.palette=blue",
      { status: 500, body: { detail: "Internal server error" } },
      { status: 200, body: { palette: "blue" } },
    );
    await expect(pickPalette("orange")).rejects.toThrow("Internal server error");
    expect(shownPalette()).toBe("blue");
  });
});
