/**
 * Payments (#134): each keeps its own day, currency and that day's BNR rate,
 * and each item is priced in RON or EUR. What is left to pay stays fixed in
 * the item's currency, whatever the rate does later.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { Migrator } from "kysely/migration";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { ApiRecord } from "@/lib/client/api";
import { dataInRon, paidIn, recordInRon } from "@/lib/client/item-money";
import { buildExpenseReport, buildPaymentReport, paymentLinesFor, type PlannerData } from "@/lib/client/expenses";
import { shouldAutoMigrate } from "@/lib/db";
import { todayInRomania } from "@/lib/domain/dates";
import type { Currency } from "@/lib/domain/currency";
import { hasPrice, PRICE_NEEDED } from "@/lib/domain/price";
import { DEFAULT_LANG, setCurrentLang } from "@/lib/i18n";

import { call as callRoute, signIn, type Routes } from "./helpers";

/** BNR as the tests know it: rates by day; a missing day has none. */
const bnr = vi.hoisted(() => ({ rates: {} as Record<string, number> }));
vi.mock("@/lib/services/exchange-rates", () => ({
  rateOn: async (_db: unknown, day: string) => (bnr.rates[day] ? { date: day, rate: bnr.rates[day] } : null),
}));

let routes: Record<string, Routes>;
beforeAll(async () => {
  routes = {
    attires: await import("@/app/api/v1/attires/route"),
    attire: await import("@/app/api/v1/attires/[id]/route"),
    overview: await import("@/app/api/v1/overview/route"),
    history: await import("@/app/api/v1/history/route"),
    undo: await import("@/app/api/v1/history/[id]/undo/route"),
  } as Record<string, Routes>;
});
beforeEach(async () => {
  bnr.rates = { "2026-12-01": 5, "2026-12-02": 5.1 };
  await signIn();
});

const call = (route: string, method: keyof Routes, options?: Parameters<typeof callRoute>[2]) =>
  callRoute(routes[route], method, options);
const add = async (body: Record<string, unknown>) =>
  (await call("attires", "POST", { body: { attire_type: "bride", description: "Rochie", ...body } })).body as ApiRecord;
const edit = (id: number, body: Record<string, unknown>) =>
  call("attire", "PATCH", { params: { id: String(id) }, body });
const read = async (id: number) => (await call("attire", "GET", { params: { id: String(id) } })).body as ApiRecord;
const undoLatest = async () => {
  const [entry] = (await call("history", "GET")).body as Array<{ id: number }>;
  return call("undo", "POST", { params: { id: String(entry.id) } });
};

describe("payments on an item", () => {
  it("get the rate of their day, and keep it when something else is edited", async () => {
    const dress = await add({
      price: 500,
      currency: "EUR",
      payments: [{ paid_on: "2026-12-01", amount: 1250, currency: "RON", note: "Avans" }],
    });
    expect(dress).toMatchObject({
      currency: "EUR",
      payments: [{ paid_on: "2026-12-01", amount: 1250, currency: "RON", rate: 5, note: "Avans" }],
    });
    expect(dress).not.toHaveProperty("amount_paid");

    // BNR's figure for that day reads differently now: the payment's doesn't move.
    bnr.rates["2026-12-01"] = 9;
    const [first] = dress.payments;
    const saved = { id: first.id, paid_on: first.paid_on, amount: 1300, currency: "RON", note: null };
    expect((await edit(dress.id, { payments: [saved] })).body.payments).toEqual([{ ...saved, rate: 5 }]);
    // A new day is a new rate.
    expect((await edit(dress.id, { payments: [{ ...saved, paid_on: "2026-12-02" }] })).body.payments[0].rate).toBe(5.1);
    // Leaving payments out leaves them alone.
    expect((await edit(dress.id, { price: 600 })).body).toMatchObject({ price: 600, payments: [{ amount: 1300 }] });
  });

  it("are refused when dated in the future, not above 0, or no longer there", async () => {
    const dress = await add({ price: 500 });
    const payment = { paid_on: "2026-12-01", amount: 10, currency: "RON" };
    expect((await edit(dress.id, { payments: [{ ...payment, paid_on: "2999-01-01" }] })).status).toBe(422);
    expect((await edit(dress.id, { payments: [{ ...payment, amount: 0 }] })).status).toBe(422);
    expect((await edit(dress.id, { payments: [{ ...payment, currency: "USD" }] })).status).toBe(422);
    // The good payment of a refused list isn't kept either.
    expect((await edit(dress.id, { payments: [payment, { ...payment, id: 999_999 }] })).status).toBe(409);
    expect((await read(dress.id)).payments).toEqual([]);
  });

  it("can't be added while there is no price, but saved ones can still be corrected or removed", async () => {
    const payment = { paid_on: "2026-12-01", amount: 10, currency: "RON", note: null };
    const refused = await call("attires", "POST", { body: { attire_type: "bride", price: 0, payments: [payment] } });
    expect(refused).toMatchObject({ status: 422, body: { detail: PRICE_NEEDED } });
    const dress = await add({});
    expect((await edit(dress.id, { payments: [payment] })).status).toBe(422);
    // The price may come in the same save.
    const paid = (await edit(dress.id, { price: 50, payments: [payment] })).body;
    expect(paid.payments).toHaveLength(1);

    const [{ id }] = paid.payments;
    expect((await edit(dress.id, { price: 0, payments: [{ ...payment, id }, payment] })).status).toBe(422);
    expect((await edit(dress.id, { price: 0, payments: [{ ...payment, id, amount: 5 }] })).body).toMatchObject({
      price: 0,
      payments: [{ amount: 5 }],
    });
    expect((await edit(dress.id, { payments: [] })).body.payments).toEqual([]);
  });

  it("need a price that counts for the kind of item", () => {
    expect(hasPrice("attires", { price: "0" })).toBe(false);
    expect(hasPrice("attires", { price: "12.5" })).toBe(true);
    expect(hasPrice("decorations", { price: 20, quantity: 0 })).toBe(false);
    expect(hasPrice("decorations", { price: 20, quantity: null })).toBe(true);
    // A restaurant is priced per guest, so a deposit can be paid before anyone has replied.
    expect(hasPrice("venues", { venue_type: "restaurant", price_menu_standard: 0, price_drinks: 40 })).toBe(true);
    expect(hasPrice("venues", { venue_type: "restaurant", fees: [{ name: "Slujba", amount: 100 }] })).toBe(false);
    // The final drinks bill counts only when the price per person is an estimate.
    expect(hasPrice("venues", { price_drinks_total: 900, drinks_price_mode: "average_per_person" })).toBe(true);
    expect(hasPrice("venues", { price_drinks_total: 900, drinks_price_mode: "fixed_per_person" })).toBe(false);
    // A church or City Hall costs its fees, as sent or as stored.
    expect(hasPrice("venues", { venue_type: "church", price_menu_standard: 90, fees: [] })).toBe(false);
    expect(hasPrice("venues", { venue_type: "church", fees: [{ name: "Slujba", amount: 0 }] })).toBe(false);
    expect(hasPrice("venues", { venue_type: "city_hall", fees: JSON.stringify([{ name: "Taxa", amount: 100 }]) })).toBe(
      true,
    );
  });

  it("come back with Undo, after an edit and after the item was deleted", async () => {
    const dress = await add({ price: 500, payments: [{ paid_on: "2026-12-01", amount: 100, currency: "EUR" }] });
    await edit(dress.id, { payments: [{ paid_on: "2026-12-02", amount: 7, currency: "RON" }] });
    expect((await undoLatest()).status).toBe(200);
    expect((await read(dress.id)).payments).toEqual(dress.payments);

    await call("attire", "DELETE", { params: { id: String(dress.id) } });
    const { getDb } = await import("@/lib/db");
    expect(await (await getDb()).selectFrom("payments").select("id").execute()).toEqual([]);
    expect((await undoLatest()).status).toBe(200);
    expect(await read(dress.id)).toEqual(dress);
  });

  it("saved while BNR can't be reached get their rate later", async () => {
    const dress = await add({ price: 500, payments: [{ paid_on: "2026-12-03", amount: 100, currency: "EUR" }] });
    expect(dress.payments[0].rate).toBeNull();
    bnr.rates["2026-12-03"] = 5.2;
    expect((await call("overview", "GET")).body.attires[0].payments[0].rate).toBe(5.2);
    // Stored now: the same figure stays even if BNR is gone again.
    bnr.rates = {};
    expect((await read(dress.id)).payments[0].rate).toBe(5.2);
  });

  it("restore what an item had paid when it was deleted before payments had rows of their own", async () => {
    const { getDb } = await import("@/lib/db");
    const db = await getDb();
    const row = {
      id: 77,
      attire_type: "bride",
      attire_category: "dress",
      description: "Rochie veche",
      price: 900,
      amount_paid: 400,
      due_date: null,
      notes: null,
    };
    await db
      .insertInto("audit_log")
      .values({
        at: Date.now(),
        user_id: null,
        actor: "tester",
        action: "delete",
        entity: "attires",
        entity_id: 77,
        summary: "Deleted attire",
        before_rows: JSON.stringify([{ table: "attires", id: 77, row }]),
        after_rows: JSON.stringify([{ table: "attires", id: 77, row: null }]),
      })
      .execute();
    expect((await undoLatest()).status).toBe(200);
    expect(await read(77)).toMatchObject({
      currency: "RON",
      payments: [{ amount: 400, currency: "RON", paid_on: todayInRomania() }],
    });
    // And undoing that takes the payment away with the item.
    expect((await undoLatest()).status).toBe(200);
    expect(await db.selectFrom("payments").select("id").execute()).toEqual([]);
  });
});

describe("the exchange rate chosen for an item", () => {
  it("is BNR's of that day and stays put; without a day the item follows today's", async () => {
    const photo = await add({ price: 1000, currency: "EUR", rate_on: "2026-12-01" });
    expect(photo).toMatchObject({ rate_on: "2026-12-01", rate: 5, rest_rate_on: null, rest_rate: null });

    bnr.rates["2026-12-01"] = 9;
    expect((await edit(photo.id, { price: 1100, rate_on: "2026-12-01" })).body).toMatchObject({ price: 1100, rate: 5 });
    expect((await edit(photo.id, { price: 1200 })).body).toMatchObject({ rate_on: "2026-12-01", rate: 5 });
    // What is left to pay can have another day's rate, or today's.
    expect((await edit(photo.id, { rest_rate_on: "2026-12-02" })).body).toMatchObject({
      rate: 5,
      rest_rate_on: "2026-12-02",
      rest_rate: 5.1,
    });
    expect((await edit(photo.id, { rest_rate_on: "today" })).body).toMatchObject({
      rate: 5,
      rest_rate_on: "today",
      rest_rate: null,
    });
    expect((await edit(photo.id, { rate_on: null, rest_rate_on: null })).body).toMatchObject({
      rate_on: null,
      rate: null,
      rest_rate_on: null,
    });

    expect((await undoLatest()).status).toBe(200);
    expect(await read(photo.id)).toMatchObject({ rate_on: "2026-12-01", rate: 5, rest_rate_on: "today" });
  });

  it("refuses a future day, something that isn't a day, and a rate of one's own making", async () => {
    const photo = await add({ price: 1000 });
    for (const body of [
      { rate_on: "2999-01-01" },
      { rest_rate_on: "2999-01-01" },
      { rate_on: "today" },
      { rest_rate_on: "tomorrow" },
      { rate: 4 },
    ]) {
      expect((await edit(photo.id, body)).status, JSON.stringify(body)).toBe(422);
    }
  });

  it("is found later when BNR couldn't be reached, and the change can still be undone", async () => {
    const photo = await add({ price: 1000, rate_on: "2026-12-03", rest_rate_on: "2026-12-04" });
    expect(photo).toMatchObject({ rate: null, rest_rate: null });
    bnr.rates = { "2026-12-03": 5.2, "2026-12-04": 5.3 };
    expect((await call("overview", "GET")).body.attires[0]).toMatchObject({ rate: 5.2, rest_rate: 5.3 });
    bnr.rates = {};
    expect(await read(photo.id)).toMatchObject({ rate: 5.2, rest_rate: 5.3 });
    expect((await undoLatest()).status).toBe(200);
    expect((await call("overview", "GET")).body.attires).toEqual([]);
  });

  it("doesn't get in the way of undoing a change made before items had one", async () => {
    const photo = await add({ price: 1000 });
    await edit(photo.id, { price: 1500 });
    const { getDb } = await import("@/lib/db");
    const db = await getDb();
    const entry = await db.selectFrom("audit_log").selectAll().orderBy("id", "desc").executeTakeFirstOrThrow();
    const asBefore = (rows: string) =>
      JSON.stringify(
        JSON.parse(rows, (key, value) =>
          ["rate_on", "rate", "rest_rate_on", "rest_rate"].includes(key) ? undefined : value,
        ),
      );
    await db
      .updateTable("audit_log")
      .set({ before_rows: asBefore(entry.before_rows), after_rows: asBefore(entry.after_rows) })
      .where("id", "=", entry.id)
      .execute();
    expect((await undoLatest()).status).toBe(200);
    expect((await read(photo.id)).price).toBe(1000);
  });
});

describe("paid and left to pay", () => {
  beforeAll(() => setCurrentLang("en"));
  afterAll(() => setCurrentLang(DEFAULT_LANG));

  const paid = (amount: number, currency: "RON" | "EUR", rate: number | null) => ({
    paid_on: "2026-12-01",
    amount,
    currency,
    rate,
    note: null,
  });
  const planner = (records: Partial<PlannerData>) =>
    ({
      guests: [],
      tables: [],
      venues: [],
      attires: [],
      decorations: [],
      entertainments: [],
      "photo-videos": [],
      "other-expenses": [],
      tasks: [],
      ...records,
    }) as PlannerData;
  const reports = (records: Partial<PlannerData>, today: number, shown: Currency = "RON") => {
    const data = dataInRon(planner(records), today, shown);
    const report = buildExpenseReport(data, (value) => value.toFixed(2));
    return { report, payments: buildPaymentReport(data, report) };
  };
  const dress = (fields: Record<string, unknown>) =>
    ({ id: 1, attire_type: "bride", description: "Dress", ...fields }) as ApiRecord;

  it("Andrei's example: 500 EUR, half paid in RON, still leaves 250 EUR after the rate moves", () => {
    const item = dress({ price: 500, currency: "EUR", payments: [paid(1250, "RON", 5)] });
    for (const today of [5, 5.3]) {
      const [line] = reports({ attires: [item] }, today).payments.lines;
      expect(line.remaining! / today).toBeCloseTo(250, 6);
      expect(line.remaining).toBeCloseTo(250 * today, 6);
      expect(line.status).toBe("partial");
    }
  });

  it("a RON item keeps its RON remainder, also when part was paid in EUR", () => {
    const item = dress({ price: 4000, currency: "RON", payments: [paid(1000, "RON", 5), paid(100, "EUR", 5)] });
    for (const today of [5, 5.3]) expect(reports({ attires: [item] }, today).payments.lines[0].remaining).toBe(2500);
  });

  it("adds items in both currencies at today's rate", () => {
    const { report, payments } = reports(
      {
        attires: [dress({ price: 1000, currency: "RON", payments: [paid(400, "RON", 5)] })],
        venues: [
          {
            id: 1,
            name: "Church",
            venue_type: "church",
            currency: "EUR",
            fees: [{ name: "Service", amount: 100 }],
            payments: [paid(20, "EUR", 4.9)],
          } as unknown as ApiRecord,
        ],
      },
      5.2,
    );
    expect(report.total).toBeCloseTo(1000 + 520, 6);
    expect(payments.totalPaid).toBeCloseTo(400 + 98, 6); // the 20 EUR at their own day's 4.9
    expect(payments.totalRemaining).toBeCloseTo(600 + 416, 6);
  });

  it("prices a restaurant in EUR, its vendor team menus included", () => {
    const { report } = reports(
      {
        guests: [{ id: 1, rsvp_status: "yes", menu_type: "standard" } as unknown as ApiRecord],
        venues: [
          {
            id: 1,
            name: "Lac",
            venue_type: "restaurant",
            currency: "EUR",
            price_menu_standard: 60,
            price_drinks: 20,
            price_menu_vendor: 30,
          } as unknown as ApiRecord,
        ],
        entertainments: [
          {
            id: 1,
            type: "music",
            description: "Band",
            currency: "RON",
            price: 8000,
            team_menus_standard: 2,
          } as unknown as ApiRecord,
        ],
      },
      5,
    );
    expect(report.venues[0].cost).toBe((60 + 20 + 2 * 30) * 5);
    expect(report.total).toBe(700 + 8000);
  });

  it("counts an item as paid when only a rounded cent is missing", () => {
    // 333.33 EUR at 5.0977 is 1699.216 RON, and nobody can pay a tenth of a ban.
    const item = dress({ price: 333.33, currency: "EUR", payments: [paid(1699.21, "RON", 5.0977)] });
    const [line] = reports({ attires: [item] }, 5.2).payments.lines;
    expect(line).toMatchObject({ status: "paid", remaining: 0 });
  });

  // What formatMoney writes: RON as they are, euros at today's rate.
  const written = (ron: number | null, today: number, shown: Currency) => (shown === "EUR" ? ron! / today : ron!);

  it.each([
    // Contract signed at 5.00, 500 EUR paid at 5.10, today 5.30.
    { name: "the item's own by default", rest: {}, ron: 2500, eur: 500 },
    { name: "today's", rest: { rest_rate_on: "today" }, ron: 2650, eur: 500 },
    { name: "another day's", rest: { rest_rate_on: "2026-12-02", rest_rate: 5.2 }, ron: 2600, eur: 500 },
  ])("an item in EUR with a rate of its own; the rest at $name", ({ rest, ron, eur }) => {
    const item = dress({
      price: 1000,
      currency: "EUR",
      rate_on: "2026-12-01",
      rate: 5,
      ...rest,
      payments: [paid(2550, "RON", 5.1)],
    });
    for (const [shown, cost, paidSoFar, left] of [
      ["RON", 5000, 2550, ron],
      ["EUR", 1000, 500, eur],
    ] as const) {
      const { report, payments } = reports({ attires: [item] }, 5.3, shown);
      expect(written(report.total, 5.3, shown)).toBeCloseTo(cost, 6);
      expect(written(payments.totalPaid, 5.3, shown)).toBeCloseTo(paidSoFar, 6);
      expect(written(payments.totalRemaining, 5.3, shown)).toBeCloseTo(left, 6);
    }
  });

  it("an item in RON with a rate of its own changes only its euros", () => {
    const item = dress({
      price: 5000,
      currency: "RON",
      rate_on: "2026-12-01",
      rate: 5,
      payments: [paid(1000, "RON", 5.1)],
    });
    for (const [shown, cost, left] of [
      ["RON", 5000, 4000],
      ["EUR", 1000, 800],
    ] as const) {
      const { report, payments } = reports({ attires: [item] }, 5.3, shown);
      expect(written(report.total, 5.3, shown)).toBeCloseTo(cost, 6);
      expect(written(payments.totalRemaining, 5.3, shown)).toBeCloseTo(left, 6);
    }
  });

  it("an item that follows today's rate can still fix the rate of what is left", () => {
    const item = dress({ price: 1000, currency: "EUR", rest_rate_on: "2026-12-01", rest_rate: 5, payments: [] });
    const { report, payments } = reports({ attires: [item] }, 5.3);
    expect(report.total).toBeCloseTo(5300, 6);
    expect(payments.totalRemaining).toBeCloseTo(5000, 6);
  });

  it("gives each page's records the same left to pay as the budget", () => {
    const decor = {
      id: 4,
      name: "Vases",
      price: 100,
      quantity: 5,
      payments: [paid(200, "RON", 5)],
    } as unknown as ApiRecord;
    expect(paymentLinesFor("decorations", [recordInRon(decor, 5, "RON")]).get(4)).toMatchObject({
      paid: 200,
      remaining: 300,
      status: "partial",
    });

    // A restaurant's bill: its guests' menus, the final drinks price and the band's menus.
    const venue = {
      id: 1,
      name: "Lac",
      venue_type: "restaurant",
      price_menu_standard: 300,
      price_drinks: 100,
      drinks_price_mode: "average_per_person",
      price_drinks_total: 150,
      payments: [paid(400, "RON", 5)],
    };
    const party = {
      guests: [1, 2].map((id) => ({ id, rsvp_status: "yes", menu_type: "standard" }) as unknown as ApiRecord),
      entertainments: [{ id: 1, type: "music", team_menus_standard: 1 } as unknown as ApiRecord],
      "photo-videos": [],
    };
    const lines = paymentLinesFor("venues", [recordInRon(venue as unknown as ApiRecord, 5, "RON")], party);
    expect(lines.get(1)).toMatchObject({ cost: 3 * 300 + 150, remaining: 650 });
    expect(lines.size).toBe(1);
  });

  it("uses today's rate for a payment whose own isn't known yet", () => {
    expect(paidIn(dress({ currency: "EUR", payments: [paid(520, "RON", null)] }), "EUR", 5.2)).toBeCloseTo(100, 9);
  });
});

describe("payments migration", () => {
  it("turns what was paid so far into one RON payment made today, and can be taken back", async () => {
    const { createDb } = await import("@/lib/db");
    const { buildMigrations } = await import("@/lib/db/migrations");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wedding-payments-"));
    const db = createDb({ dialect: "sqlite", location: path.join(dir, "old.db") }).withoutPlugins();
    // Only what came before it, so this keeps testing the same step when later migrations land.
    const names = Object.keys(buildMigrations("sqlite")).filter((name) => name <= "2026_12_23_0002_payments");
    const provider = {
      getMigrations: async () =>
        Object.fromEntries(Object.entries(buildMigrations("sqlite")).filter(([name]) => names.includes(name))),
    };
    const migrator = new Migrator({ db, provider, allowUnorderedMigrations: true });
    try {
      expect((await migrator.migrateTo("2026_12_19_0005_guest_rsvp_group_id")).error).toBeUndefined();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const old = db as any;
      await old
        .insertInto("attires")
        .values([
          { attire_type: "bride", description: "Paid in part", price: 4000, amount_paid: 1000 },
          { attire_type: "groom", description: "Nothing paid", price: 900, amount_paid: 0 },
          { attire_type: "groom", description: "Never filled in", price: 900, amount_paid: null },
        ])
        .execute();
      await old.insertInto("other_expenses").values({ name: "Rings", price: 2500, amount_paid: 2500 }).execute();

      expect((await migrator.migrateToLatest()).error).toBeUndefined();
      expect(
        await old
          .selectFrom("payments")
          .select(["item_table", "item_id", "paid_on", "amount", "currency", "rate"])
          .orderBy("id")
          .execute(),
      ).toEqual([
        { item_table: "attires", item_id: 1, paid_on: todayInRomania(), amount: 1000, currency: "RON", rate: null },
        {
          item_table: "other_expenses",
          item_id: 1,
          paid_on: todayInRomania(),
          amount: 2500,
          currency: "RON",
          rate: null,
        },
      ]);
      expect(
        (await old.selectFrom("attires").select("currency").execute()).map((row: { currency: string }) => row.currency),
      ).toEqual(["RON", "RON", "RON"]);

      expect((await migrator.migrateDown()).error).toBeUndefined();
      expect((await old.selectFrom("attires").select("amount_paid").orderBy("id").execute())[0].amount_paid).toBe(1000);
    } finally {
      await db.destroy();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("doesn't run on a Vercel preview, which shares the live database, unless told to", () => {
    const env = (values: Record<string, string>) => values as unknown as NodeJS.ProcessEnv;
    expect(shouldAutoMigrate(env({ VERCEL: "1", VERCEL_ENV: "preview" }))).toBe(false);
    expect(shouldAutoMigrate(env({ VERCEL: "1", VERCEL_ENV: "preview", DATABASE_AUTO_MIGRATE: "true" }))).toBe(true);
    expect(shouldAutoMigrate(env({ VERCEL: "1", VERCEL_ENV: "production" }))).toBe(true);
    expect(shouldAutoMigrate(env({}))).toBe(true);
    expect(shouldAutoMigrate(env({ DATABASE_AUTO_MIGRATE: "false" }))).toBe(false);
  });
});

describe("today in Romania", () => {
  it("is already tomorrow late in the evening UTC", () => {
    expect(todayInRomania(new Date("2026-12-23T22:30:00Z"))).toBe("2026-12-24");
    expect(todayInRomania(new Date("2026-12-23T21:30:00Z"))).toBe("2026-12-23");
  });
});
