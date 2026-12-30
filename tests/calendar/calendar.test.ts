import type { WeddingDates } from "@/shared/client/event-details";
import type { PlannerData } from "@/shared/domain/records";
import { beforeEach, describe, expect, it } from "vitest";

import {
  addMonths,
  calendarItems,
  canMove,
  movedTo,
  isLate,
  nearestDay,
  sameDayIn,
  weeksOf,
  type CalendarItem,
} from "@/features/calendar/model/calendar";
import { buildExpenseReport } from "@/features/expenses/model/expense-report";
import { buildPaymentReport } from "@/features/expenses/model/payment-report";
import { dataInRon } from "@/features/expenses/model/item-money";
import { setCurrentLang } from "@/shared/i18n";
import type { Currency } from "@/shared/domain/currency";
import { itemAt } from "@/shared/item-at";

import { anAttire, aTask, aVenue } from "../support/records";

const NOTHING = { date: null, time: null, location_name: null };
const NO_WEDDING: WeddingDates = {
  event_date: null,
  event_time: null,
  location_name: null,
  church: NOTHING,
  city_hall: NOTHING,
};
const EMPTY: PlannerData = {
  guests: [],
  tables: [],
  venues: [],
  attires: [],
  decorations: [],
  entertainments: [],
  "photo-videos": [],
  "other-expenses": [],
  tasks: [],
};

function items(data: Partial<PlannerData>, event: Partial<WeddingDates> = {}, currency: Currency = "RON") {
  const all = { ...EMPTY, ...data };
  const priced = dataInRon(all, 5, currency);
  const format = (ron: number) => (currency === "EUR" ? `${ron / 5} EUR` : `${ron} RON`);
  return calendarItems(
    all,
    buildPaymentReport(priced, buildExpenseReport(priced, format)),
    { ...NO_WEDDING, ...event },
    { currency, rate: 5, format },
  );
}

beforeEach(() => setCurrentLang("en"));

describe("what is on the calendar", () => {
  it("has each planned instalment on its day, and moves only that one", () => {
    const planned_payments = [
      { due_on: "2027-05-01", amount: 300, note: "Second" },
      { due_on: "2027-06-01", amount: 200, note: null },
    ];
    const dress = anAttire({ id: 1, price: 1000, due_date: "2027-07-01", planned_payments });
    const found = items({ attires: [dress] });
    expect(found.map(({ date, detail }) => [date, detail])).toEqual([
      ["2027-05-01", "300 RON · Second"],
      ["2027-06-01", "200 RON"],
      ["2027-07-01", "500 RON"],
    ]);
    expect(movedTo(itemAt(found, 1), "2027-06-09")).toEqual({
      planned_payments: [planned_payments[0], { due_on: "2027-06-09", amount: 200, note: null }],
    });
    expect(movedTo(itemAt(found, 2), "2027-07-09")).toEqual({ due_date: "2027-07-09" });
  });

  it("has the wedding, the ceremonies and the last day for answers", () => {
    const found = items(
      {},
      {
        event_date: "2027-06-12",
        event_time: "17:00",
        location_name: "Casa",
        church: { date: null, time: "14:00", location_name: null },
        city_hall: { date: "2027-06-10", time: null, location_name: "Primăria" },
      },
    );
    expect(found.map(({ date, moment, detail }) => [date, moment, detail])).toEqual([
      ["2027-05-13", "deadline", null],
      ["2027-06-10", "city_hall", "Primăria"],
      // No date of its own: the wedding day.
      ["2027-06-12", "church", "at 14:00"],
      ["2027-06-12", "restaurant", "at 17:00 · Casa"],
    ]);
  });

  it("leaves out ceremonies nothing is known about, and everything without a date", () => {
    expect(
      items({ tasks: [aTask({ title: "Cândva" })] }, { event_date: "2027-06-12" }).map(({ moment }) => moment),
    ).toEqual(["deadline", "restaurant"]);
    expect(items({})).toEqual([]);
  });

  it("has what is left to pay until it is paid, and each payment on its own day", () => {
    const suit = anAttire({
      id: 7,
      attire_type: "groom",
      attire_category: "suit",
      description: "Costum",
      price: 1000,
      currency: "RON",
      due_date: "2027-03-01",
      payments: [{ id: 1, paid_on: "2027-01-05", amount: 100, currency: "EUR", rate: 4, note: null }],
    });
    const shown = (list: CalendarItem[]) => list.map(({ kind, date, detail }) => [kind, date, detail]);
    expect(shown(items({ attires: [suit] }))).toEqual([
      ["paid", "2027-01-05", "400 RON"],
      ["due", "2027-03-01", "600 RON"],
    ]);
    // The money that was handed over stays what it was, whichever currency is shown.
    expect(shown(items({ attires: [suit] }, {}, "EUR"))[0]).toEqual(["paid", "2027-01-05", "100 EUR"]);
    expect(shown(items({ attires: [{ ...suit, price: 400 }] }))).toEqual([["paid", "2027-01-05", "400 RON"]]);
  });

  it("asks no more money for a venue that isn't the one picked, and keeps what it was paid", () => {
    const church = aVenue({
      id: 3,
      name: "Biserica",
      venue_type: "church",
      currency: "RON",
      due_date: "2027-03-01",
      fees: [{ name: "Cununia", amount: 500 }],
      payments: [{ id: 1, paid_on: "2027-01-05", amount: 100, currency: "RON", rate: null, note: null }],
    });
    const kinds = (is_option: boolean) => items({ venues: [{ ...church, is_option }] }).map(({ kind }) => kind);
    expect([kinds(false), kinds(true)]).toEqual([["paid", "due"], ["paid"]]);
  });

  it("is late only when still to be done or paid, and only due dates can be moved", () => {
    const both = items({
      tasks: [
        aTask({ id: 1, title: "A", due_date: "2027-01-01", done: true }),
        aTask({ id: 2, title: "B", due_date: "2027-01-01", done: false }),
      ],
    });
    const open = itemAt(both, 1);
    expect(both.map((item) => isLate(item, "2027-01-02"))).toEqual([false, true]);
    expect(isLate(open, "2027-01-01")).toBe(false);
    expect(canMove(open)).toBe(true);
    expect(items({}, { event_date: "2027-06-12" }).some(canMove)).toBe(false);
  });
});

describe("months", () => {
  it("are whole weeks from Monday", () => {
    const january = weeksOf("2027-01");
    expect([itemAt(january, 0)[0], january.at(-1)!.at(-1), january.length]).toEqual(["2026-12-28", "2027-01-31", 5]);
    // Four weeks exactly, and one that spreads over six.
    expect(weeksOf("2027-02")).toHaveLength(4);
    expect(weeksOf("2027-05")).toHaveLength(6);
    // The clock changes in March and October must not skip or repeat a day.
    for (const month of ["2027-03", "2027-10"])
      expect(new Set(weeksOf(month).flat()).size).toBe(weeksOf(month).length * 7);
  });

  it("follow each other over the year's end, and shorter ones end sooner", () => {
    expect([addMonths("2026-12", 1), addMonths("2027-01", -1)]).toEqual(["2027-01", "2026-12"]);
    expect([sameDayIn("2027-02", "2027-01-31"), sameDayIn("2027-02", "2027-01-15")]).toEqual([
      "2027-02-28",
      "2027-02-15",
    ]);
  });

  it("without anything lead to the next day that has something, or else the last", () => {
    const tasks = ["2027-01-10", "2027-03-05"].map((due_date, id) => aTask({ id, title: "A", due_date }));
    expect([
      nearestDay(items({ tasks }), "2027-02"),
      nearestDay(items({ tasks }), "2027-06"),
      nearestDay([], "2027-02"),
    ]).toEqual(["2027-03-05", "2027-03-05", null]);
  });
});
