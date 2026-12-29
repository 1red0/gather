/**
 * The BNR euro rate: read from its XML files, stored by day, and the last
 * published one used for weekends and holidays. BNR itself is never called.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createUser } from "@/server/auth/new-accounts";
import { getDb } from "@/server/db";

import { call, signIn, type Routes } from "./helpers";

type Service = typeof import("@/features/expenses/server/exchange-rates");

const cube = (date: string, eur: number) =>
  `<Cube date="${date}"><Rate currency="AED">1.2032</Rate><Rate currency="EUR">${eur}</Rate><Rate currency="HUF" multiplier="100">1.3270</Rate></Cube>`;
const file = (...cubes: string[]) =>
  `<?xml version="1.0" encoding="utf-8"?><DataSet xmlns="https://www.bnr.ro/xsd"><Header><PublishingDate>2026-12-22</PublishingDate></Header><Body><OrigCurrency>RON</OrigCurrency>${cubes.join("\n")}</Body></DataSet>`;

const RECENT = "https://curs.bnr.ro/nbrfxrates10days.xml";
const year = (n: number) => `https://curs.bnr.ro/files/xml/years/nbrfxrates${n}.xml`;

let answers: Record<string, string>;
const fetched: string[] = [];
let service: Service;

beforeEach(async () => {
  answers = {};
  fetched.length = 0;
  vi.stubGlobal("fetch", async (url: string) => {
    fetched.push(url);
    if (!(url in answers)) throw new Error("unreachable");
    return new Response(answers[url]);
  });
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-23T12:00:00Z") }); // a Wednesday
  // A fresh copy, so no test sees what another one read.
  vi.resetModules();
  service = await import("@/features/expenses/server/exchange-rates");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("BNR's file", () => {
  it("gives the euro's rate for each day", () => {
    expect(service.parseBnrRates(file(cube("2026-12-22", 5.1012), cube("2026-12-21", 5.0998)))).toEqual([
      { date: "2026-12-22", rate: 5.1012 },
      { date: "2026-12-21", rate: 5.0998 },
    ]);
  });

  it("gives nothing for a page that isn't the file", () => {
    expect(service.parseBnrRates("<html><body>Curs de schimb</body></html>")).toEqual([]);
  });
});

describe("the rate of a day", () => {
  it("is read once, then comes from the database", async () => {
    const db = await getDb();
    answers[RECENT] = file(cube("2026-12-23", 5.1), cube("2026-12-22", 5.09));
    expect(await service.rateOn(db, "2026-12-23")).toEqual({ date: "2026-12-23", rate: 5.1 });
    expect(await service.rateOn(db, "2026-12-22")).toEqual({ date: "2026-12-22", rate: 5.09 });
    expect(fetched).toEqual([RECENT]);
  });

  it("is Friday's at the weekend", async () => {
    const db = await getDb();
    answers[RECENT] = file(cube("2026-12-21", 5.2), cube("2026-12-18", 5.08), cube("2026-12-17", 5.07));
    expect(await service.rateOn(db, "2026-12-20")).toEqual({ date: "2026-12-18", rate: 5.08 });
  });

  it("is the last one published before 13:00, and today's after", async () => {
    const db = await getDb();
    answers[RECENT] = file(cube("2026-12-22", 5.09));
    expect((await service.rateOn(db, "2026-12-23"))?.date).toBe("2026-12-22");
    answers[RECENT] = file(cube("2026-12-23", 5.1), cube("2026-12-22", 5.09));
    vi.setSystemTime(new Date("2026-12-23T12:20:00Z"));
    expect((await service.rateOn(db, "2026-12-23"))?.date).toBe("2026-12-23");
  });

  it("is found in the yearly files for an older date, across the new year", async () => {
    const db = await getDb();
    answers[year(2025)] = file(cube("2025-12-31", 5.0985));
    answers[year(2026)] = file(cube("2026-01-05", 5.09), cube("2026-03-10", 5.0901));
    expect(await service.rateOn(db, "2026-03-10")).toEqual({ date: "2026-03-10", rate: 5.0901 });
    expect(await service.rateOn(db, "2026-01-01")).toEqual({ date: "2025-12-31", rate: 5.0985 });
  });

  it("is unknown, not a much older one, when BNR can't be reached; the failure is remembered", async () => {
    const db = await getDb();
    await db.insertInto("exchange_rates").values({ date: "2026-10-01", rate: 5 }).execute();
    expect(await service.rateOn(db, "2026-12-23")).toBeNull();
    expect(await service.rateOn(db, "2026-12-23")).toBeNull();
    expect(fetched).toEqual([RECENT]);
  });
});

describe("GET /exchange-rate", () => {
  const route = async () => (await import("@/app/api/v1/exchange-rate/route")) as Routes;

  it("falls back to the European Central Bank, then to a fixed rate", async () => {
    await signIn();
    answers["https://api.frankfurter.dev/v1/latest?base=EUR&symbols=RON"] = JSON.stringify({
      date: "2026-12-22",
      rates: { RON: 5.11 },
    });
    expect((await call(await route(), "GET")).body).toEqual({ rate: 5.11, date: "2026-12-22", source: "ECB" });

    answers = {};
    vi.setSystemTime(new Date("2026-12-23T12:20:00Z"));
    expect((await call(await route(), "GET")).body).toEqual({ rate: 5.34, date: null, source: "Fallback" });
  });

  it("gives the rate of a past day, or null when it can't be had", async () => {
    await signIn();
    const on = async (date: string) => call(await route(), "GET", { query: `date=${date}` });
    answers[RECENT] = file(cube("2026-12-18", 5.05) + cube("2026-12-21", 5.1));
    // A Saturday: Friday's rate is in force.
    expect((await on("2026-12-19")).body).toEqual({ rate: 5.05, date: "2026-12-18", source: "BNR" });
    expect((await on("2024-06-12")).body).toBeNull();
    expect((await on("2999-01-01")).status).toBe(422);
    expect((await on("yesterday")).status).toBe(422);
  });

  it("stores the day's rate for a view-only account too, and is closed to visitors", async () => {
    expect((await call(await route(), "GET")).status).toBe(401);
    await createUser(await getDb(), "nasii", "godparents password", { role: "viewer" });
    await call(await import("@/app/api/auth/login/route"), "POST", {
      body: { username: "nasii", password: "godparents password" },
    });
    answers[RECENT] = file(cube("2026-12-23", 5.1));
    expect(await call(await route(), "GET")).toEqual({
      status: 200,
      body: { rate: 5.1, date: "2026-12-23", source: "BNR" },
    });
  });
});
