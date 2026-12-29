/** Payments (#134): each keeps its own day, currency and that day's BNR rate. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { todayInRomania } from "@/shared/domain/dates";
import { hasPrice } from "@/shared/domain/price";
import { REFUSALS } from "@/shared/domain/refusals";
import { itemAt } from "@/shared/item-at";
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
    const first = itemAt(dress.payments, 0);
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
    expect(refused).toMatchObject({ status: 422, body: { detail: REFUSALS.priceNeeded } });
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
    const { getDb } = await import("@/server/db");
    expect(await (await getDb()).selectFrom("payments").select("id").execute()).toEqual([]);
    expect((await undoLatest()).status).toBe(200);
    expect(await read(dress.id)).toEqual(dress);
  });

  it("saved while BNR can't be reached get their rate later", async () => {
    const dress = await add({ price: 500, payments: [{ paid_on: "2026-12-03", amount: 100, currency: "EUR" }] });
    expect(itemAt(dress.payments, 0).rate).toBeNull();
    bnr.rates["2026-12-03"] = 5.2;
    expect((await call("overview", "GET")).body.attires[0].payments[0].rate).toBe(5.2);
    // Stored now: the same figure stays even if BNR is gone again.
    bnr.rates = {};
    expect(itemAt((await read(dress.id)).payments, 0).rate).toBe(5.2);
  });

  it("restore what an item had paid when it was deleted before payments had rows of their own", async () => {
    const { getDb } = await import("@/server/db");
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
        summary: 'Deleted attire "Dress"',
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

describe("today in Romania", () => {
  it("is already tomorrow late in the evening UTC", () => {
    expect(todayInRomania(new Date("2026-12-23T22:30:00Z"))).toBe("2026-12-24");
    expect(todayInRomania(new Date("2026-12-23T21:30:00Z"))).toBe("2026-12-23");
  });
});
