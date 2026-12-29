/** Whoever leaves the guest list leaves the wedding's history too; what it says about others stays. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { Migrator } from "kysely/migration";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { translateSummary } from "@/features/history/model/history-text";
import { getDb } from "@/server/db";
import { acrossEvents } from "@/server/db/event-scope";
import { SUMMARY_LENGTH, forget, type StoredChange } from "@/server/db/forget-guests";
import { DEFAULT_LANG, setCurrentLang } from "@/shared/i18n";

import { call as callRoute, signIn, type Routes } from "./helpers";

type Rec = Record<string, unknown> & { id: number };
let routes: Record<string, Routes>;

beforeAll(async () => {
  routes = {
    guests: await import("@/app/api/v1/guests/route"),
    guest: await import("@/app/api/v1/guests/[id]/route"),
    partner: await import("@/app/api/v1/guests/[id]/partner/route"),
    rsvpLink: await import("@/app/api/v1/guests/[id]/rsvp-link/route"),
    publicRsvp: await import("@/app/api/rsvp/[token]/route"),
    tables: await import("@/app/api/v1/tables/route"),
    table: await import("@/app/api/v1/tables/[id]/route"),
    history: await import("@/app/api/v1/history/route"),
    undo: await import("@/app/api/v1/history/[id]/undo/route"),
  };
});
beforeEach(signIn);

const call = (route: string, method: keyof Routes, options?: Parameters<typeof callRoute>[2]) =>
  callRoute(routes[route], method, options);
const at = (id: number, body?: unknown) => ({ params: { id: String(id) }, body });

async function ok(route: string, method: keyof Routes, options?: Parameters<typeof callRoute>[2]) {
  const result = await call(route, method, options);
  expect(result.status, JSON.stringify(result.body)).toBe(200);
  return result.body;
}

const addGuest = async (name: string, more: object = {}) =>
  (await ok("guests", "POST", {
    body: { name, guest_side: "bride", guest_type: "friend", menu_type: "standard", ...more },
  })) as Rec;
const summaries = async () =>
  ((await ok("history", "GET", { query: "limit=100" })) as unknown as Array<Rec & { summary: string }>).map(
    (entry) => entry.summary,
  );
/** Everything the history holds, as it is stored. */
const stored = async () =>
  JSON.stringify(
    await acrossEvents(await getDb())
      .selectFrom("audit_log")
      .selectAll()
      .execute(),
  );

describe("deleting a guest", () => {
  it("erases every trace of them, former names, phone and notes included", async () => {
    const dan = await addGuest("Dan Vechi", { phone: "0712345678" });
    await ok("guest", "PATCH", at(dan.id, { name: "Dan Nou", notes: "Alergie la nuci" }));
    await addGuest("Dana Vechi");
    await ok("guest", "DELETE", at(dan.id));

    expect(await stored()).not.toMatch(/Dan Vechi|Dan Nou|0712345678|nuci/);
    expect(await summaries()).toEqual(["Deleted 1 guest", "Added guest Dana Vechi"]);
  });

  it("keeps what the history says about others, and that can still be undone", async () => {
    const ana = await addGuest("Ana");
    const vlad = await addGuest("Vlad");
    await ok("partner", "PATCH", at(ana.id, { partner_guest_id: vlad.id }));
    await ok("partner", "DELETE", at(ana.id));
    const table = (await ok("tables", "POST", { body: { table_type: "guests" } })) as Rec;
    for (const { id } of [ana, vlad]) await ok("guest", "PATCH", at(id, { table_id: table.id }));
    await ok("table", "DELETE", at(table.id));
    await ok("guest", "DELETE", at(vlad.id));

    expect(await stored()).not.toContain("Vlad");
    const [, deletion] = (await ok("history", "GET", { query: "limit=100" })) as unknown as Rec[];
    expect(deletion.summary).toMatch(/^Deleted table .*2 guests unseated$/);
    await ok("undo", "POST", at(deletion.id));
    expect(await ok("guest", "GET", at(ana.id))).toMatchObject({
      table_id: table.id,
      partner_id: null,
      plus_one: false,
    });
  });

  it("happens too when the change that added them is reverted", async () => {
    await addGuest("Dan Pop");
    const [added] = (await ok("history", "GET")) as unknown as Rec[];
    expect(await ok("undo", "POST", at(added.id))).toMatchObject({ undone_at: expect.any(Number) });
    expect(await ok("guests", "GET")).toEqual([]);
    expect(await stored()).not.toContain("Dan Pop");
  });

  it("happens too to a plus-one who no longer comes, and their guest's answer can still be reverted", async () => {
    const mara = await addGuest("Mara Pop");
    const { token } = (await ok("rsvpLink", "POST", at(mara.id))) as unknown as { token: string };
    const answer = (body: object) =>
      ok("publicRsvp", "POST", { params: { token }, body: { children: 0, ceremonies: {}, menus: {}, ...body } });
    await answer({ status: "yes", plus_one: { name: "Vlad Ionescu", menu_type: "vegetarian" } });
    await answer({ status: "yes", plus_one: null });

    expect(await stored()).not.toContain("Vlad");
    expect((await summaries()).slice(0, 2)).toEqual([
      "Mara Pop replied through their RSVP link: will attend; removed plus-one (deleted guest)",
      "Mara Pop replied through their RSVP link: will attend; brings plus-one (deleted guest)",
    ]);
    const [latest] = (await ok("history", "GET")) as unknown as Rec[];
    await ok("undo", "POST", at(latest.id));
    expect(await ok("guest", "GET", at(mara.id))).toMatchObject({
      partner_id: null,
      plus_one: false,
      rsvp_status: "yes",
    });
  });
});

describe("taking names out of a summary", () => {
  const change = (summary: string, rows: Array<[number, string]> = [], id = 1): StoredChange => ({
    id,
    action: "update",
    entity: "guests",
    entity_id: null,
    summary,
    before: rows.map(([guest, name]) => ({ table: "guests", id: guest, row: { name, menu_type: "standard" } })),
    after: rows.map(([guest, name]) => ({ table: "guests", id: guest, row: { name, menu_type: "vegetarian" } })),
  });
  const ERASED = change("Edited guest Ana", [[1, "Ana"]], 9);
  const summaryOf = (one: StoredChange, present: Array<[number, string]>) =>
    forget([ERASED, one], new Map(present)).rewritten.find(({ id }) => id === one.id)?.summary ?? one.summary;

  it("leaves alone a longer name that holds the erased one", () => {
    expect(summaryOf(change("Paired Ana Maria with Ana", [[2, "Ana Maria"]]), [[2, "Ana Maria"]])).toBe(
      "Paired Ana Maria with (deleted guest)",
    );
    expect(summaryOf(change("Edited guest Anamaria"), [[2, "Anamaria"]])).toBe("Edited guest Anamaria");
  });

  it("leaves alone another guest of the same name", () => {
    expect(summaryOf(change("Edited guest Ana", [[2, "Ana"]]), [[2, "Ana"]])).toBe("Edited guest Ana");
  });

  it("takes out a name the end of a long summary cut in two", () => {
    const start = `Dan replied through their RSVP link: will attend; ${"x".repeat(SUMMARY_LENGTH - 53)} `;
    expect(summaryOf(change(`${start}An`), [[2, "Dan"]])).toBe(`${start}(deleted guest)`);
  });

  it("reads well in Romanian", () => {
    setCurrentLang("ro");
    try {
      expect(translateSummary("Undid: Paired Ana with (deleted guest)")).toContain("(invitat șters)");
      expect(translateSummary("Deleted 1 guest")).toBe("1 invitat șters");
      expect(translateSummary("Deleted 2 guests")).toBe("2 invitați șterși");
    } finally {
      setCurrentLang(DEFAULT_LANG);
    }
  });
});

it("a migration erases the guests who were deleted before the history forgot them", async () => {
  const { createDb } = await import("@/server/db");
  const { buildMigrations } = await import("@/server/db/migrations");
  const db = createDb({
    dialect: "sqlite",
    location: path.join(fs.mkdtempSync(path.join(os.tmpdir(), "wedding-migrate-")), "old.db"),
  }).withoutPlugins();
  const migrator = new Migrator({
    db,
    provider: { getMigrations: async () => buildMigrations("sqlite") },
    allowUnorderedMigrations: true,
  });
  try {
    expect((await migrator.migrateTo("2026_12_28_app_texts")).error).toBeUndefined();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const old = db as any;
    await old.insertInto("events").values({ id: 7, name: "Nunta", created_at: 1 }).execute();
    const row = { id: 40, name: "Dan Pop", phone: "0712345678" };
    const entry = { event_id: 7, at: 5, user_id: null, actor: "ana", entity: "guests", entity_id: 40 };
    const snap = (value: object | null) => JSON.stringify([{ table: "guests", id: 40, row: value }]);
    await old
      .insertInto("audit_log")
      .values([
        { ...entry, action: "create", summary: "Added guest Dan Pop", before_rows: snap(null), after_rows: snap(row) },
        {
          ...entry,
          action: "delete",
          summary: "Deleted guest Dan Pop",
          before_rows: snap(row),
          after_rows: snap(null),
        },
      ])
      .execute();
    expect((await migrator.migrateToLatest()).error).toBeUndefined();
    const left = await old.selectFrom("audit_log").selectAll().execute();
    expect(left).toHaveLength(1);
    expect(left[0]).toMatchObject({
      at: 5,
      actor: "ana",
      action: "delete",
      summary: "Deleted 1 guest",
      before_rows: "[]",
      after_rows: "[]",
    });
  } finally {
    await db.destroy();
  }
});
