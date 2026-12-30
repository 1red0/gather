/** Offers from vendors (#337): they are there to compare, and only what is booked counts in the budget. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { buildExpenseReport } from "@/features/expenses/model/expense-report";
import { buildPaymentReport } from "@/features/expenses/model/payment-report";
import { DEFAULT_LANG, setCurrentLang } from "@/shared/i18n";
import { signIn } from "../support/accounts";
import { at, call, ok } from "../support/api";
import { lastChange, undo } from "../support/history";
import { withOldDatabase } from "../support/databases";
import { aGuest, anEntertainment, aPlanner, aVenue } from "../support/records";

beforeAll(() => setCurrentLang("en"));
afterAll(() => setCurrentLang(DEFAULT_LANG));

const wedding = (offer: Parameters<typeof anEntertainment>[0]) =>
  aPlanner({
    guests: [aGuest({ rsvp_status: "yes" })],
    venues: [aVenue({ name: "Lac", price_menu_standard: 300 })],
    entertainments: [
      anEntertainment({ id: 1, description: "Band", price: 8000 }),
      anEntertainment({ id: 2, description: "DJ", price: 9000, team_menus_standard: 2, ...offer }),
    ],
  });

const reportOf = (data: ReturnType<typeof wedding>) => {
  const report = buildExpenseReport(data, String);
  return { report, payments: buildPaymentReport(data, report) };
};

describe("an offer in the budget", () => {
  it.each(["asked", "offer", "declined"] as const)(
    "costs nothing while it is '%s', nor does its team eat",
    (status) => {
      const { report, payments } = reportOf(wedding({ booking_status: status }));
      expect(report.total).toBe(8000 + 300);
      expect(report.teamMenus.total).toBe(0);
      expect(payments.lines.map((line) => line.item)).toEqual(["Lac", "Band"]);
    },
  );

  it("counts once it is booked, with its team's menus", () => {
    expect(reportOf(wedding({ booking_status: "booked" })).report.total).toBe(8000 + 9000 + 300 + 600);
  });

  it("still counts what was already paid for it, with nothing left to pay", () => {
    const { report, payments } = reportOf(wedding({ booking_status: "declined", amount_paid: 500 }));
    expect(report.total).toBe(8000 + 300 + 500);
    expect(payments.lines.find((line) => line.item === "DJ")).toMatchObject({
      cost: 500,
      paid: 500,
      remaining: 0,
      status: "paid",
      subcategory: "Not booked",
    });
  });
});

describe("the stage of a vendor in the API", () => {
  beforeEach(signIn);

  it("is booked unless something else is said, and can be changed and undone", async () => {
    const band = await ok("entertainments", "POST", { body: { type: "music" } });
    expect(band.booking_status).toBe("booked");
    const changed = await ok("entertainment", "PATCH", at(band.id, { booking_status: "offer" }));
    expect(changed.booking_status).toBe("offer");
    expect((await undo((await lastChange()).id)).status).toBe(200);
    expect((await ok("entertainment", "GET", at(band.id))).booking_status).toBe("booked");
  });

  it("refuses one that doesn't exist, and a decor item bought zero times", async () => {
    expect((await call("attires", "POST", { body: { attire_type: "bride", booking_status: "maybe" } })).status).toBe(
      422,
    );
    expect((await call("decorations", "POST", { body: { name: "Arch", quantity: 0 } })).status).toBe(422);
  });

  it("leaves what was saved before as it was, so that older changes can still be undone", async () => {
    await withOldDatabase("2027_01_03_invite_names", async ({ db, finish }) => {
      await db.insertInto("events").values({ id: 9, name: "Old", created_at: 1 }).execute();
      await db.insertInto("attires").values({ attire_type: "bride", event_id: 9 }).execute();
      await finish();
      expect(await db.selectFrom("attires").select("booking_status").execute()).toEqual([{ booking_status: null }]);
    });
  });
});
