/**
 * The demo answers for the server in the visitor's browser (demo.ts). These
 * tests hold it to the real API: a screen that works in the app must not find
 * a field missing there.
 */
import { beforeEach, describe, expect, it } from "vitest";

import * as eventRoute from "@/app/api/v1/event/route";
import * as invitationRoute from "@/app/api/v1/invitation/route";
import * as overviewRoute from "@/app/api/v1/overview/route";
import * as roomRoute from "@/app/api/v1/room/route";
import type { ApiRecord } from "@/lib/client/api";
import { demoApi } from "@/lib/client/demo";
import { LANGS, setCurrentLang } from "@/lib/i18n";

import { call, signIn, type Routes } from "./helpers";

let api: ReturnType<typeof demoApi>;
const get = async <T = ApiRecord[]>(path: string) => (await api(`/api/v1/${path}`, "GET", undefined)) as T;
const send = async (method: string, path: string, body?: unknown) => (await api(`/api/v1/${path}`, method, body)) as ApiRecord;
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
    const real = (await call(overviewRoute as Routes, "GET")).body as Record<string, object[]>;
    const demo = await get<Record<string, object[]>>("overview");
    expect(Object.keys(demo).sort()).toEqual(Object.keys(real).sort());
    for (const [list, rows] of Object.entries(real)) {
      for (const row of demo[list]) expect(Object.keys(row).sort(), list).toEqual(Object.keys(rows[0]).sort());
    }
    for (const [path, route] of [["event", eventRoute], ["invitation", invitationRoute], ["room", roomRoute]] as const) {
      expect(Object.keys(await get<object>(path)).sort(), path).toEqual(Object.keys((await call(route as Routes, "GET")).body).sort());
    }
  });

  it("tell of the same wedding in both languages", async () => {
    const [ro, en] = await Promise.all(LANGS.map(async (lang) => {
      setCurrentLang(lang);
      return (await demoApi()("/api/v1/overview", "GET", undefined)) as Record<string, ApiRecord[]>;
    }));
    for (const list of Object.keys(ro)) expect(en[list].map(({ id }) => id), list).toEqual(ro[list].map(({ id }) => id));
    expect(en.tasks[0].title).not.toBe(ro.tasks[0].title);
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
    const partner = (await get("guests")).find(({ id, partner_id }) => id === mirela.partner_id || partner_id === mirela.id)!;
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
    const other = (await demoApi()("/api/v1/guests", "GET", undefined)) as ApiRecord[];
    expect(other.some(({ name }) => name === "Cosmin Albu")).toBe(true);
  });

  it("say what needs a wedding of one's own", async () => {
    const { id } = await guest("Cosmin Albu");
    await expect(send("POST", `guests/${id}/rsvp-link`)).rejects.toThrow("Demo-ul nu are linkuri");
    await expect(send("POST", "invites", {})).rejects.toThrow("Creează un cont");
  });
});
