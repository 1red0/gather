/**
 * The demo answers for the server in the visitor's browser. These tests hold it to
 * the real API: a screen that works in the app must not find a field missing there.
 */
import { beforeEach, describe, expect, it } from "vitest";
import * as appearanceRoute from "@/app/api/v1/appearance/route";
import * as budgetRoute from "@/app/api/v1/budget/route";
import * as eventRoute from "@/app/api/v1/event/route";
import * as invitationRoute from "@/app/api/v1/invitation/route";
import * as overviewRoute from "@/app/api/v1/overview/route";
import * as roomRoute from "@/app/api/v1/room/route";
import { answerWith, api as fetchApi } from "@/shared/client/api";
import { demoApi } from "@/features/demo/model/demo";
import { setCurrentLang, translator, type Lang } from "@/shared/i18n";
import { itemAt } from "@/shared/item-at";
import { call } from "../support/api";
import type { Routes } from "../support/routes";
import { signIn } from "../support/accounts";

/** What the demo answers with, read as freely as a browser would. */
type Row = ReturnType<typeof JSON.parse>;

let api: ReturnType<typeof demoApi>;

const get = async <T = Row[]>(path: string) => (await api(`/api/v1/${path}`, "GET", undefined)) as T;

const send = async (method: string, path: string, body?: unknown) =>
  (await api(`/api/v1/${path}`, method, body)) as Row;

beforeEach(() => {
  setCurrentLang("ro");
  api = demoApi();
});

describe("the demo's answers", () => {
  it("have the same fields as the server's", async () => {
    await signIn();
    const sources = import.meta.glob<Routes>("../../src/app/api/v1/*/route.ts");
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
      const saved = await call(await sources[`../../src/app/api/v1/${list}/route.ts`]!(), "POST", { body });
      expect(saved.status, `${list}: ${JSON.stringify(saved.body)}`).toBeLessThan(300);
    }
    const real = (await call(overviewRoute, "GET")).body as Record<string, object[]>;
    const demo = await get<Record<string, object[]>>("overview");
    expect(Object.keys(demo).sort()).toEqual(Object.keys(real).sort());
    for (const [list, rows] of Object.entries(real)) {
      for (const row of demo[list] ?? [])
        expect(Object.keys(row).sort(), list).toEqual(Object.keys(itemAt(rows, 0)).sort());
    }
    for (const [path, route] of [
      ["appearance", appearanceRoute],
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
    const overviewIn = async (lang: Lang) => {
      setCurrentLang(lang);
      return (await demoApi()("/api/v1/overview", "GET", undefined)) as Record<string, Row[]>;
    };
    const [ro, en] = [await overviewIn("ro"), await overviewIn("en")];
    const ids = (rows: Row[] = []) => rows.map(({ id }) => id);
    for (const [list, rows] of Object.entries(ro)) expect(ids(en[list]), list).toEqual(ids(rows));
    expect(en.tasks?.[0]?.title).not.toBe(ro.tasks?.[0]?.title);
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
