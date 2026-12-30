/** Payment plans (#344): instalments with a date and an amount each, and writing one down as paid. */
import { beforeEach, describe, expect, it } from "vitest";

import { duesOf } from "@/features/expenses/model/dues";
import { recordInRon } from "@/features/expenses/model/item-money";
import { paidDraft, reachesDue } from "@/features/expenses/model/payment-drafts";
import { plannedDrafts, plannedPayload } from "@/features/expenses/model/planned-drafts";
import { asksNext, covers, paidChanges } from "@/features/expenses/model/record-paid";
import { todayInRomania } from "@/shared/domain/dates";
import { itemAt } from "@/shared/item-at";
import { signIn } from "../support/accounts";
import { refusedWith } from "../support/api";
import { anAttire } from "../support/records";
import { add, edit, read, undoLatest } from "./payments";

const PLAN = [
  { due_on: "2027-05-01", amount: 300, note: "Second" },
  { due_on: "2027-06-01", amount: 200, note: null },
];
const dress = (fields: Parameters<typeof anAttire>[0] = {}) =>
  anAttire({ id: 1, price: 1000, due_date: "2027-07-01", planned_payments: PLAN, ...fields });
const shown = (dues: ReturnType<typeof duesOf>) => dues.map(({ date, amount, planned }) => [date, amount, planned]);

describe("what is due for an item", () => {
  it("is each instalment on its day, then the rest", () => {
    expect(shown(duesOf(dress(), 1000, false))).toEqual([
      ["2027-05-01", 300, 0],
      ["2027-06-01", 200, 1],
      ["2027-07-01", 500, null],
    ]);
  });

  it("is never more than what is left to pay", () => {
    expect(shown(duesOf(dress(), 400, false))).toEqual([
      ["2027-05-01", 300, 0],
      ["2027-06-01", 100, 1],
    ]);
    expect(duesOf(dress(), 0, false)).toEqual([]);
  });

  it("keeps a restaurant's instalments as agreed while its cost can still grow", () => {
    expect(shown(duesOf(dress(), 0, true))).toEqual([
      ["2027-05-01", 300, 0],
      ["2027-06-01", 200, 1],
      ["2027-07-01", null, null],
    ]);
  });

  it("knows an instalment in the item's own currency too", () => {
    const inRon = recordInRon(dress({ currency: "EUR" }), 5, "RON");
    expect(itemAt(duesOf(inRon, 5000, false), 0)).toMatchObject({
      amount: 1500,
      own: { amount: 300, currency: "EUR" },
    });
  });

  it("has the rest without a date when none was chosen", () => {
    expect(shown(duesOf(dress({ planned_payments: [], due_date: null }), 1000, false))).toEqual([[null, 1000, null]]);
    expect(duesOf(dress({ planned_payments: [], due_date: null }), null, false)).toEqual([]);
  });
});

describe("writing a payment down as paid", () => {
  const paid = { amount: 300, currency: "RON" as const, paid_on: "2027-05-02", next: null };
  const [second, , rest] = duesOf(dress(), 1000, false);

  it("takes the instalment out of the plan and keeps its note", () => {
    const changes = paidChanges(dress(), second!, paid, 5);
    expect(changes).toEqual({
      payments: [{ paid_on: "2027-05-02", amount: 300, currency: "RON", note: "Second" }],
      planned_payments: [PLAN[1]],
    });
  });

  it("leaves what wasn't paid of an instalment, and counts euros at the rate", () => {
    const left = (amount: number, currency: "RON" | "EUR") =>
      paidChanges(dress(), second!, { ...paid, amount, currency }, 5).planned_payments;
    expect(left(100, "RON")).toEqual([{ ...PLAN[0], amount: 200 }, PLAN[1]]);
    expect(left(60, "EUR")).toEqual([PLAN[1]]);
  });

  it("leaves the plan alone when that instalment was changed meanwhile", () => {
    const moved = dress({ planned_payments: [{ ...PLAN[0]!, due_on: "2027-05-20" }] });
    expect(paidChanges(moved, second!, paid, 5).planned_payments).toEqual(moved.planned_payments);
  });

  it("asks for the next date only once the last one has come and something is left", () => {
    expect(asksNext(dress(), rest!, { paid_on: "2027-07-01" }, false)).toBe(true);
    expect(asksNext(dress(), rest!, { paid_on: "2027-06-30" }, false)).toBe(false);
    expect(asksNext(dress(), rest!, { paid_on: "2027-07-01" }, true)).toBe(false);
    expect(asksNext(dress(), second!, { paid_on: "2027-07-01" }, false)).toBe(false);
    expect(covers(rest!, { amount: 500, currency: "RON" }, 5)).toBe(true);
    expect(covers(rest!, { amount: 90, currency: "EUR" }, 5)).toBe(false);
    expect(paidChanges(dress(), rest!, { ...paid, next: "2027-08-01" }, 5).due_date).toBe("2027-08-01");
    expect(paidChanges(dress(), rest!, { ...paid, next: "" }, 5).due_date).toBeNull();
  });
});

describe("the plan in the form", () => {
  it("is saved soonest first, and an instalment that is paid becomes today's payment", () => {
    const drafts = plannedDrafts(PLAN).toReversed();
    expect(plannedPayload(drafts)).toEqual(PLAN);
    const payment = paidDraft(itemAt(drafts, 1), "EUR");
    expect(payment).toMatchObject({ amount: "300", currency: "EUR", note: "Second", saved: null });
    expect(reachesDue([payment], payment.paid_on)).toBe(true);
    expect(reachesDue([payment], "2999-01-01")).toBe(false);
    expect(reachesDue([payment], "")).toBe(false);
  });
});

describe("the plan in the API", () => {
  beforeEach(signIn);

  it("is stored in order, follows Undo, and stays when something else is edited", async () => {
    const saved = await add({ price: 1000, planned_payments: PLAN.toReversed() });
    expect(saved.planned_payments).toEqual(PLAN);
    expect((await edit(saved.id, { price: 1200 })).body.planned_payments).toEqual(PLAN);
    const today = { paid_on: todayInRomania(), amount: 300, currency: "RON" };
    await edit(saved.id, { payments: [today], planned_payments: [PLAN[1]] });
    expect(await read(saved.id)).toMatchObject({ payments: [{ amount: 300 }], planned_payments: [PLAN[1]] });
    await undoLatest();
    expect(await read(saved.id)).toMatchObject({ payments: [], planned_payments: PLAN });
  });

  it("needs a price and amounts above 0, but can be shortened without a price", async () => {
    const free = await add({ price: null });
    expect((await edit(free.id, { planned_payments: PLAN })).body).toEqual(refusedWith("priceNeeded"));
    const priced = await add({ price: 500, planned_payments: PLAN });
    expect((await edit(priced.id, { planned_payments: [{ ...PLAN[0], amount: 0 }] })).status).toBe(422);
    expect((await edit(priced.id, { price: null })).status).toBe(200);
    expect((await edit(priced.id, { planned_payments: [PLAN[0]] })).status).toBe(200);
  });
});
