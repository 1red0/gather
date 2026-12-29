/** The day whose BNR rate an item is converted at. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { call } from "../support/api";
import { signIn } from "../support/accounts";
import { add, edit, read, undoLatest } from "./payments";

/** BNR as the tests know it: rates by day; a missing day has none. */
const bnr = vi.hoisted((): { rates: Record<string, number | undefined> } => ({ rates: {} }));

vi.mock("@/features/expenses/server/exchange-rates", () => ({
  rateOn: async (_db: unknown, day: string) => (bnr.rates[day] ? { date: day, rate: bnr.rates[day] } : null),
}));

beforeEach(async () => {
  bnr.rates = { "2026-12-01": 5, "2026-12-02": 5.1 };
  await signIn();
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
    const { getDb } = await import("@/server/db");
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
