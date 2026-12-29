/** How many people come, children included. */
import { beforeEach, describe, expect, it } from "vitest";
import { aGuest, aPlanner, aVenue } from "../support/records";
import { signIn } from "../support/accounts";

beforeEach(signIn);

describe("client totals", () => {
  it("count children in the seating parties, the dashboard and the budget", async () => {
    const { buildParties, seatsFor } = await import("@/features/seating/model/seating");
    const { buildExpenseReport } = await import("@/features/expenses/model/expense-report");
    const { setCurrentLang, DEFAULT_LANG } = await import("@/shared/i18n");
    setCurrentLang("en");
    const guest = (fields: Parameters<typeof aGuest>[0]) => aGuest({ rsvp_status: "yes", ...fields });
    const ana = guest({ id: 1, name: "Ana", children_count: 2 });
    const dan = guest({ id: 2, name: "Dan", partner_id: 3 });
    const ioana = guest({ id: 3, name: "Ioana", menu_type: "vegetarian" });
    const radu = guest({ id: 4, name: "Radu", rsvp_status: "pending", children_count: 1 });

    const parties = buildParties([ana, dan, ioana, radu]);
    expect(parties.map((party) => [party.holder.name, party.seats, party.children])).toEqual([
      ["Ana", 3, 2],
      ["Dan", 2, 0],
      ["Radu", 2, 1],
    ]);
    expect(seatsFor([ana, dan, ioana, radu])).toBe(7);

    const venue = aVenue({
      id: 1,
      name: "Hall",
      venue_type: "restaurant",
      price_menu_standard: 100,
      price_menu_vegetarian: 90,
      price_drinks: 50,
      drinks_price_mode: "fixed_per_person",
    });
    const data = aPlanner({
      guests: [ana, dan, ioana, radu],
      venues: [venue],
    });
    const money = (value: number) => String(value);
    // Only confirmed guests' children: 2, at the standard rate while no children's price is set; no drinks for them.
    let report = buildExpenseReport(data, money);
    expect(report.childrenCount).toBe(2);
    expect(report.rows.map((row) => [row.item, row.amount])).toEqual([
      ["Hall: Standard menus", 200],
      ["Hall: Vegetarian menus", 90],
      ["Hall: Children's menus", 200],
      ["Hall: Drinks", 150],
    ]);
    report = buildExpenseReport({ ...data, venues: [{ ...venue, price_menu_child: 40 }] }, money);
    expect(report.rows.find((row) => row.item === "Hall: Children's menus")?.amount).toBe(80);
    expect(report.total).toBe(200 + 90 + 80 + 150);

    // Without children there is no children's row.
    report = buildExpenseReport({ ...data, guests: [dan, ioana] }, money);
    expect(report.rows.some((row) => row.item.includes("Children"))).toBe(false);
    setCurrentLang(DEFAULT_LANG);
  });

  it("shows the RSVP notes in the history in Romanian", async () => {
    const { setCurrentLang, DEFAULT_LANG } = await import("@/shared/i18n");
    const { translateSummary } = await import("@/features/history/model/history-text");
    setCurrentLang("ro");
    try {
      expect(
        translateSummary(
          "Mara Pop replied through their RSVP link: will attend; 2 children; brings plus-one Vlad Ionescu",
        ),
      ).toBe("Mara Pop a răspuns prin link: vine; 2 copii; vine cu însoțitorul Vlad Ionescu");
      expect(
        translateSummary("Mara Pop replied through their RSVP link: can't attend; removed plus-one Vlad Ionescu"),
      ).toBe("Mara Pop a răspuns prin link: nu poate veni; a renunțat la însoțitorul Vlad Ionescu");
      expect(translateSummary("Ana replied through their RSVP link: will attend")).toBe(
        "Ana a răspuns prin link: vine",
      );
    } finally {
      setCurrentLang(DEFAULT_LANG);
    }
  });
});
