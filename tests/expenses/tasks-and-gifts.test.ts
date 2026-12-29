/** Payments, tasks and gifts through the API. */
import { beforeEach, describe, expect, it } from "vitest";
import { call } from "../support/api";
import { signIn } from "../support/accounts";
import { addGuest } from "../support/guests";

beforeEach(signIn);

describe("payments, tasks and gifts", () => {
  it("stores what was paid and when the rest is due", async () => {
    const payment = (amount: number) => ({ paid_on: "2026-12-01", amount, currency: "RON" });
    const created = await call("venues", "POST", {
      body: { name: "Hall", price_menu_standard: 90, payments: [payment(5000)], due_date: "2027-05-01" },
    });
    expect(created.body).toMatchObject({ payments: [payment(5000)], due_date: "2027-05-01" });
    const id = String(created.body.id);
    expect((await call("venue", "PATCH", { params: { id }, body: { due_date: "1 May" } })).status).toBe(422);
    expect((await call("venue", "PATCH", { params: { id }, body: { payments: [payment(-1)] } })).status).toBe(422);
    const patched = await call("venue", "PATCH", { params: { id }, body: { payments: [payment(7500)] } });
    expect(patched.body).toMatchObject({ payments: [payment(7500)], due_date: "2027-05-01", name: "Hall" });
  });

  it("manages tasks with a real boolean done flag", async () => {
    const created = await call("tasks", "POST", { body: { title: "Book the band", due_date: "2027-01-15" } });
    expect(created.body).toMatchObject({ title: "Book the band", done: false, due_date: "2027-01-15", notes: null });
    const id = String(created.body.id);
    const done = await call("task", "PATCH", { params: { id }, body: { done: true } });
    expect(done.body).toMatchObject({ done: true, title: "Book the band" });
    expect((await call("tasks", "GET")).body[0].done).toBe(true);
    expect((await call("tasks", "POST", { body: { title: " " } })).status).toBe(422);
  });

  it("accepts a combined photo + video package", async () => {
    const created = await call("photoVideos", "POST", {
      body: { type: "photo_video", description: "Shared package", price: 14000 },
    });
    expect(created.status).toBe(200);
    expect(created.body).toMatchObject({ type: "photo_video", price: 14000 });
    const listed = await call("photoVideosByType", "GET", { params: { type: "photo_video" } });
    expect(listed.body).toHaveLength(1);
  });

  it("records a gift on a guest", async () => {
    const guest = await addGuest({ name: "Ana", gift_amount: 500 });
    expect(guest.gift_amount).toBe(500);
    const updated = await call("guest", "PATCH", { params: { id: String(guest.id) }, body: { gift_amount: 750 } });
    expect(updated.body).toMatchObject({ gift_amount: 750, name: "Ana" });
    const cleared = await call("guest", "PATCH", { params: { id: String(guest.id) }, body: { gift_amount: null } });
    expect(cleared.body.gift_amount).toBeNull();
  });
});
