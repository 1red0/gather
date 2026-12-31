/** What a visitor changes in the demo: the rules they can run into, and undo. */
import { beforeEach, describe, expect, it } from "vitest";
import { demoApi } from "@/features/demo/model/demo";
import { setCurrentLang } from "@/shared/i18n";
import { translateSummary } from "@/features/history/model/history-text";
import { REFUSALS } from "@/shared/domain/refusals";

/** What the demo answers with, read as freely as a browser would. */
type Row = ReturnType<typeof JSON.parse>;

let api: ReturnType<typeof demoApi>;

const get = async <T = Row[]>(path: string) => (await api(`/api/v1/${path}`, "GET", undefined)) as T;

const send = async (method: string, path: string, body?: unknown) =>
  (await api(`/api/v1/${path}`, method, body)) as Row;

const guest = async (name: string) => (await get("guests")).find((one) => one.name === name)!;

beforeEach(() => {
  setCurrentLang("ro");
  api = demoApi();
});

describe("changes in the demo", () => {
  it("are kept, written in the history, and undone from there", async () => {
    const before = await guest("Cosmin Albu");
    await send("PATCH", `guests/${before.id}`, { notes: "Vine cu trenul" });
    expect((await guest("Cosmin Albu")).notes).toBe("Vine cu trenul");
    const [last] = await get("history");
    expect(last.summary).toBe("Edited guest Cosmin Albu");
    await send("POST", `history/${last.id}/undo`);
    expect(await guest("Cosmin Albu")).toEqual(before);
    await expect(send("POST", `history/${last.id}/undo`)).rejects.toThrow("already been reverted");
  });

  it("move a couple together, and refuse a table that is too small", async () => {
    const mirela = await guest("Mirela Oprea");
    await send("PATCH", `guests/${mirela.id}`, { table_id: null });
    const partner = (await get("guests")).find(
      ({ id, partner_id }) => id === mirela.partner_id || partner_id === mirela.id,
    )!;
    expect(partner.table_id).toBeNull();
    const full = (await get("tables")).find(({ occupied }) => occupied > 2)!;
    await expect(send("PATCH", `tables/${full.id}`, { capacity: 1 })).rejects.toThrow("children included");
  });

  it("erase a deleted guest from the history, as the app does", async () => {
    const cosmin = await guest("Cosmin Albu");
    await send("DELETE", `guests/${cosmin.id}`);
    expect(JSON.stringify(await get("history"))).not.toContain("Cosmin Albu");
  });

  it("belong to one visitor: another demo starts from the beginning", async () => {
    await send("DELETE", `guests/${(await guest("Cosmin Albu")).id}`);
    const other = (await demoApi()("/api/v1/guests", "GET", undefined)) as Row[];
    expect(other.some(({ name }) => name === "Cosmin Albu")).toBe(true);
  });

  /** One change of every kind a visitor can make, each by what the screen sends. */
  async function changeEverything() {
    const tables = await get("tables");
    const { id: cosmin } = await guest("Cosmin Albu");
    const added = await send("POST", "guests", {
      name: "Dana Rusu",
      guest_type: "friend",
      guest_side: "bride",
      partner: { name: "Vlad Rusu", menu_type: "vegetarian" },
    });
    const alone = await send("POST", "guests", {
      name: "Horia Rusu",
      guest_type: "friend",
      guest_side: "bride",
      children_menus: ["standard"],
    });
    await send("PATCH", `guests/${cosmin}/rsvp`, { status: "no" });
    await send("DELETE", `guests/${added.id}/partner`);
    await send("POST", `guests/${added.id}/partner`, { partner_guest_id: alone.id });
    await send("PUT", "event/ceremony-guests", { ceremony: "church", guest_ids: [cosmin] });
    await send("PUT", "event/ceremony-guests", { ceremony: "city_hall", guest_ids: [cosmin] });
    await send("PUT", "event", { event_time: "18:30" });

    await send("POST", "event/move", { event_date: "2099-05-30", move_due_dates: true, ask_again: true });

    await send("PUT", "first-steps", { hidden: true });
    await send("PUT", "first-steps", { hidden: false });
    await send("POST", "tasks/many", {
      tasks: [
        { title: "Lumânări", assignee: "Nașii" },
        { title: "Flori", due_date: "2099-05-01" },
      ],
    });

    const table = await send("POST", "tables", { table_type: "guests" });
    await send("PATCH", `guests/${added.id}`, { table_id: table.id });
    await send("POST", `guests/${added.id}/swap-seats`, { other_guest_id: cosmin });
    await send("POST", `guests/${added.id}/swap-seats`, { other_guest_id: cosmin });
    await send("PATCH", `tables/${table.id}`, { name: "Colegii" });
    await send("PUT", "room/tables", { tables: [{ id: table.id, x: 2, y: 3 }] });
    await send("PUT", "room/tables", {
      tables: [
        { id: table.id, x: 4, y: 3, rotation: 90, shape: "rect" },
        { id: tables[0].id, x: 1, y: 1 },
      ],
    });
    await send("DELETE", `tables/${table.id}`);
    await send("PUT", "room", { width: 31, length: 17 });
    const { feature } = await send("POST", "room/features", {
      kind: "bar",
      label: "Bar",
      x: 1,
      y: 1,
      width: 1,
      length: 1,
    });
    await send("PATCH", `room/features/${feature.id}`, { x: 2, y: 2 });
    await send("PATCH", `room/features/${feature.id}`, { label: "Limonadă" });
    await send("DELETE", `room/features/${feature.id}`);

    const vendors: Record<string, object> = {
      venues: { name: "Casa", venue_type: "restaurant" },
      attires: { attire_type: "bride", attire_category: "dress" },
      decorations: { decoration_type: "candles" },
      entertainments: { type: "music" },
      "photo-videos": { type: "photography" },
      "other-expenses": { name: "Verighete", category: "rings" },
    };
    for (const [list, body] of Object.entries(vendors)) {
      const { id } = await send("POST", list, body);
      const payments = [{ amount: 100, currency: "EUR", paid_on: "2026-12-01" }];
      await expect(send("PATCH", `${list}/${id}`, { payments })).rejects.toThrow(REFUSALS.priceNeeded);
      const price = list === "venues" ? { price_menu_standard: 90 } : { price: 90 };
      const paid = await send("PATCH", `${list}/${id}`, { ...price, payments, rate_on: "2026-12-01" });
      expect(paid).toMatchObject({ rate: 5.2, payments: [{ amount: 100, rate: 5.2 }] });
      await send("DELETE", `${list}/${id}`);
      await expect(send("PATCH", `${list}/${id}`, {})).rejects.toThrow("Not found");
    }
    for (const [list, body, changed] of [
      ["tasks", { title: "Sună la florărie", due_date: "2099-05-01", due_time: "17:30" }, { done: true }],
      ["day-moments", { time: "21:00", title: "Dansul mirilor" }, { place: "Ringul de dans" }],
    ] as const) {
      const { id } = await send("POST", list, body);
      expect(await send("PATCH", `${list}/${id}`, changed)).toMatchObject({ ...body, ...changed });
      await send("DELETE", `${list}/${id}`);
    }
    for (const [setting, value] of [
      ["palette", "blue"],
      ["look", "leaves"],
      ["lettering", "script"],
      ["material", "watercolour"],
    ] as const) {
      await send("PUT", setting, { [setting]: value });
      expect(await get(setting)).toEqual({ [setting]: value });
    }
    await send("PUT", "budget", { amount: 20_000, currency: "EUR" });
    await send("PUT", "invitation", { design: "wreath", names: "Ana & Mihai", message: null });
    await send("PUT", "invitation/contact", { phone: "0722 000 111" });
  }

  it("of every kind can be taken back one by one, to where the demo began", async () => {
    const paths = ["overview", "event", "room", "invitation", "palette", "look", "lettering", "material", "budget"];
    const all = () => Promise.all(paths.map((path) => get<object>(path)));
    const before = await all();
    const start = (await get("history")).length;
    await changeEverything();
    expect(await all()).not.toEqual(before);
    const made = (await get("history")).slice(0, -start);
    expect(made.length).toBeGreaterThan(40);
    for (const { id } of made) await send("POST", `history/${id}/undo`);
    expect(await all()).toEqual(before);
  });

  it("are told in the visitor's language on the History page", async () => {
    await changeEverything();
    for (const { summary } of await get("history")) expect(translateSummary(summary), summary).not.toBe(summary);
  });

  it("follow the app's rules for tables, ceremonies and the couple", async () => {
    const tables = await get("tables");
    const party = tables.find(({ table_type }) => table_type === "wedding_party")!;
    const other = tables.find(({ table_type }) => table_type === "guests")!;
    await expect(send("POST", "tables", { table_type: "wedding_party" })).rejects.toThrow("Only one wedding party");
    await expect(send("PATCH", `tables/${party.id}`, { table_type: "guests" })).rejects.toThrow("stays one");
    await expect(send("PATCH", `tables/${other.id}`, { table_number: 1 })).rejects.toThrow(
      "kept for the wedding party",
    );
    await expect(send("POST", "tables", { table_type: "guests", table_number: other.table_number })).rejects.toThrow(
      "already exists",
    );
    await expect(send("POST", "guests", { name: "Alt mire", guest_type: "groom" })).rejects.toThrow("Only one groom");
    const invited = (await send("PUT", "event/ceremony-guests", {
      ceremony: "church",
      guest_ids: [],
    })) as unknown as Row[];
    expect(new Set(invited.map(({ guest_type }) => guest_type))).toEqual(new Set(["bride", "groom", "godparent"]));
  });

  it("make the wedding party table again when godparents are added without one", async () => {
    const party = (await get("tables")).find(({ table_type }) => table_type === "wedding_party")!;
    await send("DELETE", `tables/${party.id}`);
    const godparent = await send("POST", "guests", {
      name: "Nașa Nouă",
      guest_type: "godparent",
      guest_side: "bride",
      menu_type: "standard",
      table_id: null,
      children_menus: [],
    });
    const made = (await get("tables")).find(({ table_type }) => table_type === "wedding_party")!;
    expect(made).toMatchObject({ table_number: 1 });
    expect(godparent).toMatchObject({ table_id: made.id });
    // The couple and godparents who had lost their table sit there too.
    for (const { guest_type, table_id } of await get("guests"))
      if (["bride", "groom", "godparent"].includes(guest_type)) expect(table_id).toBe(made.id);
  });

  it("say what needs a wedding of one's own", async () => {
    const { id } = await guest("Cosmin Albu");
    await expect(send("POST", `guests/${id}/rsvp-link`)).rejects.toThrow("Demo-ul nu are linkuri");
    await expect(send("POST", "invites", {})).rejects.toThrow("Creează un cont");
  });
});

describe("pairs and godparents in the demo", () => {
  const alone = (extra: object) => ({ guest_type: "friend", guest_side: "bride", menu_type: "standard", ...extra });

  it("keep a real answer, every ceremony and the table either had", async () => {
    const first = await send("POST", "guests", alone({ name: "Ana Pop", attends_church: true }));
    const second = await send("POST", "guests", alone({ name: "Dan Pop", rsvp_status: "no", attends_city_hall: true }));
    await send("PATCH", `guests/${first.id}/partner`, { partner_guest_id: second.id });
    const shared = { rsvp_status: "no", attends_church: true, attends_city_hall: true };
    expect(await guest("Ana Pop")).toMatchObject(shared);
    expect(await guest("Dan Pop")).toMatchObject(shared);
  });

  it("ask a godparent who becomes an ordinary guest for an answer and a seat", async () => {
    const godparent = await send("POST", "guests", alone({ name: "Ana Pop", guest_type: "godparent" }));
    expect(await guest("Ana Pop")).toMatchObject({ rsvp_status: "yes" });
    await send("PATCH", `guests/${godparent.id}`, { guest_type: "family", rsvp_status: "no" });
    expect(await guest("Ana Pop")).toMatchObject({ rsvp_status: "no", table_id: null });
  });
});
