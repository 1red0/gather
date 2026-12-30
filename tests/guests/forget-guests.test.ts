/** Whoever leaves the guest list leaves the wedding's history too; what it says about others stays. */

import { beforeEach, describe, expect, it } from "vitest";

import { translateSummary } from "@/features/history/model/history-text";
import { getDb } from "@/server/db";
import { acrossEvents } from "@/server/db/event-scope";
import { SUMMARY_LENGTH, forget, type StoredChange } from "@/server/db/forget-guests";
import { DEFAULT_LANG, setCurrentLang } from "@/shared/i18n";
import { itemAt } from "@/shared/item-at";

import { at, call, ok } from "../support/api";
import { signIn } from "../support/accounts";
import type { Rec } from "../support/guests";
import { withOldDatabase } from "../support/databases";

beforeEach(signIn);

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
    await ok("guestPartner", "PATCH", at(ana.id, { partner_guest_id: vlad.id }));
    await ok("guestPartner", "DELETE", at(ana.id));
    const table = (await ok("tables", "POST", { body: { table_type: "guests" } })) as Rec;
    for (const { id } of [ana, vlad]) await ok("guest", "PATCH", at(id, { table_id: table.id }));
    await ok("table", "DELETE", at(table.id));
    await ok("guest", "DELETE", at(vlad.id));

    expect(await stored()).not.toContain("Vlad");
    const deletion = itemAt((await ok("history", "GET", { query: "limit=100" })) as unknown as Rec[], 1);
    expect(deletion.summary).toMatch(/^Deleted table .*2 guests unseated$/);
    await ok("undo", "POST", at(deletion.id));
    expect(await ok("guest", "GET", at(ana.id))).toMatchObject({
      table_id: table.id,
      partner_id: null,
      plus_one: false,
    });
  });

  it("leaves their plus-one on the list when the couple keeps them, from either side of the pair", async () => {
    const table = (await ok("tables", "POST", { body: { table_type: "guests" } })) as Rec;
    for (const goes of ["guest", "plus-one"]) {
      const ana = await addGuest("Ana Mica", { gift_amount: 500 });
      const dan = await addGuest("Dan Mare", { menu_type: "vegetarian", children_menus: ["child"], children_count: 1 });
      await ok("guestPartner", "PATCH", at(ana.id, { partner_guest_id: dan.id }));
      await ok("guest", "PATCH", at(ana.id, { table_id: table.id, attends_church: true }));
      const { token } = (await ok("rsvpLink", "POST", at(ana.id))) as unknown as { token: string };
      await ok("guestRsvp", "PATCH", at(ana.id, { status: "yes" }));

      const [gone, stays] = goes === "guest" ? [ana, dan] : [dan, ana];
      const was = await ok("guest", "GET", at(stays.id));
      await ok("guest", "DELETE", { ...at(gone.id), query: "keep_plus_one=true" });

      expect((await call("guest", "GET", at(gone.id))).status).toBe(404);
      const now = await ok("guest", "GET", at(stays.id));
      expect(now).toEqual({ ...was, partner_id: null, plus_one: false, gift_amount: 500, rsvp_token: token });
      const invitation = (await ok("publicRsvp", "GET", { params: { token } })) as unknown as { guests: Rec[] };
      expect(invitation.guests.map(({ name }) => name)).toEqual([stays.name]);
      expect(await stored()).not.toContain(gone.name);
      expect(await summaries()).toContain("Deleted 1 guest");
      await ok("guest", "DELETE", at(stays.id));
    }
  });

  it("never separates the bride and groom", async () => {
    const bride = await addGuest("Mireasa", {
      guest_type: "bride",
      guest_side: "none",
      plus_one: true,
      partner: { name: "Mirele", menu_type: "standard" },
    });
    const refused = await call("guest", "DELETE", { ...at(bride.id), query: "keep_plus_one=true" });
    expect(refused.status).toBe(409);
    expect(await ok("guests", "GET")).toHaveLength(2);
  });

  it("happens too when the change that added them is reverted", async () => {
    await addGuest("Dan Pop");
    const added = itemAt((await ok("history", "GET")) as unknown as Rec[], 0);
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
    const latest = itemAt((await ok("history", "GET")) as unknown as Rec[], 0);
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
  await withOldDatabase("2026_12_28_app_texts", async ({ db, finish }) => {
    await db.insertInto("events").values({ id: 7, name: "Nunta", created_at: 1 }).execute();
    const row = { id: 40, name: "Dan Pop", phone: "0712345678" };
    const entry = { event_id: 7, at: 5, user_id: null, actor: "ana", entity: "guests", entity_id: 40 };
    const snap = (value: object | null) => JSON.stringify([{ table: "guests", id: 40, row: value }]);
    await db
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
    await finish();
    const left = await db.selectFrom("audit_log").selectAll().execute();
    expect(left).toHaveLength(1);
    expect(left[0]).toMatchObject({
      at: 5,
      actor: "ana",
      action: "delete",
      summary: "Deleted 1 guest",
      before_rows: "[]",
      after_rows: "[]",
    });
  });
});
