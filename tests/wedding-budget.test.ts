/** The most the couple wants to spend in all: saved once for the wedding, undoable, and held against the estimated total. */
import { afterEach, describe, expect, it } from "vitest";

import { translateSummary } from "@/features/history/model/history-text";
import { compareWithBudget } from "@/features/expenses/model/wedding-budget";
import { setCurrentLang } from "@/shared/i18n";

import { call, signIn, type Routes } from "./helpers";

const routes = async () => ({
  budget: (await import("@/app/api/v1/budget/route")) as Routes,
  event: (await import("@/app/api/v1/event/route")) as Routes,
  history: (await import("@/app/api/v1/history/route")) as Routes,
  undo: (await import("@/app/api/v1/history/[id]/undo/route")) as Routes,
});

afterEach(() => setCurrentLang("ro"));

describe("the wedding budget on the server", () => {
  it("starts empty, is kept in its own currency, and can be undone and removed", async () => {
    const api = await routes();
    expect((await call(api.budget, "GET")).status).toBe(401);
    await signIn();
    expect((await call(api.budget, "GET")).body).toEqual({ amount: null, currency: "RON" });

    const first = await call(api.budget, "PUT", { body: { amount: 80_000, currency: "RON" } });
    expect(first.body).toEqual({ amount: 80_000, currency: "RON", change_id: expect.any(Number) });
    const second = await call(api.budget, "PUT", { body: { amount: 15_500.5, currency: "EUR" } });
    expect((await call(api.budget, "GET")).body).toEqual({ amount: 15_500.5, currency: "EUR" });

    expect((await call(api.undo, "POST", { params: { id: String(second.body.change_id) } })).status).toBe(200);
    expect((await call(api.budget, "GET")).body).toEqual({ amount: 80_000, currency: "RON" });

    await call(api.budget, "PUT", { body: { amount: null, currency: "RON" } });
    expect((await call(api.budget, "GET")).body).toEqual({ amount: null, currency: "RON" });
  });

  it("refuses an amount that isn't more than 0, and a currency it doesn't know", async () => {
    const api = await routes();
    await signIn();
    for (const body of [
      { amount: 0, currency: "RON" },
      { amount: -5, currency: "RON" },
      { amount: 5, currency: "USD" },
      { amount: 5 },
      { currency: "RON" },
    ]) {
      expect((await call(api.budget, "PUT", { body })).status, JSON.stringify(body)).toBe(422);
    }
  });

  it("stays when the event details are saved", async () => {
    const api = await routes();
    await signIn();
    await call(api.budget, "PUT", { body: { amount: 80_000, currency: "RON" } });
    expect(
      (await call(api.event, "PUT", { body: { event_date: "2027-09-12", event_time: null, venue_id: null } })).status,
    ).toBe(200);
    expect((await call(api.budget, "GET")).body.amount).toBe(80_000);
  });

  it("is told in Romanian in the history", async () => {
    const api = await routes();
    await signIn();
    await call(api.budget, "PUT", { body: { amount: 1234.5, currency: "EUR" } });
    const last = async () =>
      translateSummary((await call(api.history, "GET", { query: "offset=0&limit=1" })).body[0].summary);
    expect(await last()).toMatch(/^Bugetul nunții a fost setat la 1\.234,50\s(EUR|€)$/);
    await call(api.budget, "PUT", { body: { amount: null, currency: "EUR" } });
    expect(await last()).toBe("Bugetul nunții a fost șters");
  });
});

describe("the costs against the budget", () => {
  const ron = (amount: number | null) => ({ amount, currency: "RON" as const });

  it("say how much is left, or how far over they are", () => {
    expect(compareWithBudget(ron(1000), 750, 5)).toEqual({ limit: 1000, left: 250, over: 0, percent: 75 });
    expect(compareWithBudget(ron(1000), 1250, 5)).toEqual({ limit: 1000, left: 0, over: 250, percent: 100 });
    expect(compareWithBudget(ron(1000), 1000, 5)).toMatchObject({ left: 0, over: 0 });
  });

  it("count a budget in euros at today's rate, without calling a rounded cent over", () => {
    expect(compareWithBudget({ amount: 1000, currency: "EUR" }, 6000, 5)).toMatchObject({ limit: 5000, over: 1000 });
    expect(compareWithBudget({ amount: 1000, currency: "EUR" }, 5000.01, 5)).toMatchObject({ left: 0, over: 0 });
  });

  it("say nothing without a budget", () => {
    expect(compareWithBudget(ron(null), 750, 5)).toBeNull();
  });
});
