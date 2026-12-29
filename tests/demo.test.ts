/**
 * The demo answers for the server in the visitor's browser (demo.ts). These
 * tests hold it to the real API: a screen that works in the app must not find
 * a field missing there.
 */
import { beforeEach, describe, expect, it } from "vitest";

import * as budgetRoute from "@/app/api/v1/budget/route";
import * as eventRoute from "@/app/api/v1/event/route";
import * as invitationRoute from "@/app/api/v1/invitation/route";
import * as overviewRoute from "@/app/api/v1/overview/route";
import * as roomRoute from "@/app/api/v1/room/route";
import { answerWith, api as fetchApi } from "@/shared/client/api";
import { demoApi } from "@/features/demo/model/demo";
import { PRICE_NEEDED } from "@/shared/domain/price";
import { LANGS, setCurrentLang, translator } from "@/shared/i18n";
import { translateSummary } from "@/features/history/model/history-text";

import { call, signIn, type Routes } from "./helpers";

let api: ReturnType<typeof demoApi>;
/** What the demo answers with, read as freely as a browser would. */
type Row = ReturnType<typeof JSON.parse>;
const get = async <T = Row[]>(path: string) => (await api(`/api/v1/${path}`, "GET", undefined)) as T;
const send = async (method: string, path: string, body?: unknown) =>
  (await api(`/api/v1/${path}`, method, body)) as Row;
const guest = async (name: string) => (await get("guests")).find((one) => one.name === name)!;

beforeEach(() => {
  setCurrentLang("ro");
  api = demoApi();
});

describe("the demo's answers", () => {
  it("have the same fields as the server's", async () => {
    await signIn();
    const sources = import.meta.glob<Routes>("../src/app/api/v1/*/route.ts");
    const bodies: Record<string, object> = {
      tables: { table_type: "guests" },
      guests: { name: "Ana", guest_type: "friend", guest_side: "bride", menu_type: "standard" },
      venues: { name: "Casa", venue_type: "restaurant" },
      attires: { attire_type: "bride" },
      decorations: { decoration_type: "candles" },
      entertainments: { type: "music" },
      "photo-videos": { type: "photography" },
      "other-expenses": { name: "Rings" },
      tasks: { title: "Call" },
    };
    for (const [list, body] of Object.entries(bodies)) {
      const saved = await call(await sources[`../src/app/api/v1/${list}/route.ts`](), "POST", { body });
      expect(saved.status, `${list}: ${JSON.stringify(saved.body)}`).toBeLessThan(300);
    }
    const real = (await call(overviewRoute, "GET")).body as Record<string, object[]>;
    const demo = await get<Record<string, object[]>>("overview");
    expect(Object.keys(demo).sort()).toEqual(Object.keys(real).sort());
    for (const [list, rows] of Object.entries(real)) {
      for (const row of demo[list]) expect(Object.keys(row).sort(), list).toEqual(Object.keys(rows[0]).sort());
    }
    for (const [path, route] of [
      ["event", eventRoute],
      ["budget", budgetRoute],
      ["invitation", invitationRoute],
      ["room", roomRoute],
    ] as const) {
      expect(Object.keys(await get<object>(path)).sort(), path).toEqual(
        Object.keys((await call(route, "GET")).body).sort(),
      );
    }
  });

  it("tell of the same wedding in both languages", async () => {
    const [ro, en] = await Promise.all(
      LANGS.map(async (lang) => {
        setCurrentLang(lang);
        return (await demoApi()("/api/v1/overview", "GET", undefined)) as Record<string, Row[]>;
      }),
    );
    for (const list of Object.keys(ro))
      expect(
        en[list].map(({ id }) => id),
        list,
      ).toEqual(ro[list].map(({ id }) => id));
    expect(en.tasks[0].title).not.toBe(ro.tasks[0].title);
  });

  it("take at most 10 children for two linked guests together, as the app does", async () => {
    const add = (name: string, children: number) =>
      send("POST", "guests", {
        name,
        guest_type: "friend",
        guest_side: "bride",
        children_menus: Array(children).fill("child"),
      });
    const [ana, radu] = [await add("Ana Pop", 10), await add("Radu Mic", 10)];
    const link = () => send("POST", `guests/${ana.id}/partner`, { partner_guest_id: radu.id });
    await expect(link()).rejects.toThrow("That makes 20 children");
    await send("PATCH", `guests/${radu.id}`, { children_menus: [] });
    await link();
    await expect(send("PATCH", `guests/${radu.id}`, { children_menus: ["child"] })).rejects.toThrow(
      "That makes 11 children",
    );
  });

  it("never seat more people at a table than it has chairs", async () => {
    for (const table of await get("tables")) expect(table.occupied, table.name).toBeLessThanOrEqual(table.capacity);
  });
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
    await expect(send("PATCH", `tables/${full.id}`, { capacity: 1 })).rejects.toThrow("assigned guest count");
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

    const table = await send("POST", "tables", { table_type: "guests" });
    await send("PATCH", `guests/${added.id}`, { table_id: table.id });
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
      tasks: { title: "Sună la florărie" },
    };
    for (const [list, body] of Object.entries(vendors)) {
      const { id } = await send("POST", list, body);
      const payments = [{ amount: 100, currency: "EUR", paid_on: "2026-12-01" }];
      if (list !== "tasks") await expect(send("PATCH", `${list}/${id}`, { payments })).rejects.toThrow(PRICE_NEEDED);
      const price = list === "venues" ? { price_menu_standard: 90 } : { price: 90 };
      const paid = await send(
        "PATCH",
        `${list}/${id}`,
        list === "tasks" ? { done: true } : { ...price, payments, rate_on: "2026-12-01" },
      );
      if (list !== "tasks") expect(paid).toMatchObject({ rate: 5.2, payments: [{ amount: 100, rate: 5.2 }] });
      await send("DELETE", `${list}/${id}`);
      await expect(send("PATCH", `${list}/${id}`, {})).rejects.toThrow("Not found");
    }
    for (const [setting, value] of [
      ["palette", "blue"],
      ["look", "leaves"],
      ["lettering", "script"],
      ["material", "watercolour"],
    ]) {
      await send("PUT", setting, { [setting]: value });
      expect(await get(setting)).toEqual({ [setting]: value });
    }
    await send("PUT", "budget", { amount: 20_000, currency: "EUR" });
    await send("PUT", "invitation", { design: "wreath", names: "Ana & Mihai", message: null });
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

describe("the screens' requests", () => {
  it("go to the demo while it is open, and to the server again after it", async () => {
    const leave = answerWith(api);
    expect(await fetchApi("/api/auth/me")).toMatchObject({ role: "editor", wedding: { name: "Ana & Mihai (demo)" } });
    expect(await fetchApi("/api/v1/exchange-rate")).toMatchObject({ source: "Demo" });
    // An older demo that closes late must not take away the newer one's answers.
    const leaveNewer = answerWith(demoApi());
    leave();
    expect(await fetchApi("/api/v1/tasks")).toHaveLength((await get("tasks")).length);
    leaveNewer();
    await expect(fetchApi("/api/v1/tasks")).rejects.toThrow();
  });

  it("don't decide the language of a page that has its own", () => {
    setCurrentLang("ro");
    expect(translator("en")("Guests")).toBe("Guests");
    expect(translator("ro")("Guests")).toBe("Invitați");
  });
});
