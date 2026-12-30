import { describe, expect, it } from "vitest";

import { guestTotals } from "@/features/dashboard/model/guest-totals";
import { tableGroups } from "@/features/dashboard/model/table-groups";
import { upcomingItems } from "@/features/dashboard/model/upcoming";
import type { PaymentLine } from "@/features/expenses/model/payment-report";
import type { Guest, PlannerData, SeatingTable } from "@/shared/domain/records";
import { itemAt } from "@/shared/item-at";

type Task = PlannerData["tasks"][number];

const task = (id: number, due_date: string | null, done = false) =>
  ({ id, title: `Task ${id}`, due_date, done }) as Task;
const bill = (id: number, due_date: string | null, status: PaymentLine["status"], remaining: number | null) =>
  ({
    resource: "attires",
    id,
    item: `Bill ${id}`,
    status,
    confirmed_so_far: null,
    dues: [{ date: due_date, amount: remaining, own: null, note: null, planned: null }],
  }) as Partial<PaymentLine> as PaymentLine;
const inRon = (amount: number) => `${amount} RON`;

describe("what is coming up", () => {
  it("puts open to-dos and unpaid bills together, soonest first and undated last", () => {
    const items = upcomingItems(
      [task(1, null), task(2, "2027-05-02"), task(3, "2027-01-01", true)],
      [bill(1, "2027-05-01", "partial", 200), bill(2, null, "unpaid", 100), bill(3, "2027-01-01", "paid", 0)],
      inRon,
    );
    expect(items.map(({ title }) => title)).toEqual(["Bill 1 · 200 RON", "Task 2", "Task 1"]);
  });

  it("shows each instalment with its own amount and note, and leads to its line on the Budget page", () => {
    const line = bill(1, "2027-06-01", "partial", 500);
    line.dues.unshift({ date: "2027-05-01", amount: 200, own: null, note: "Second", planned: 0 });
    const items = upcomingItems([], [line], inRon);
    expect(items.map(({ title, note, due, href }) => [title, note, due, href])).toEqual([
      ["Bill 1 · 200 RON", "Second", "2027-05-01", "/expenses#pay-attires-1"],
      ["Bill 1 · 500 RON", undefined, "2027-06-01", "/expenses#pay-attires-1"],
    ]);
  });

  it("leaves the amount out while it isn't known, and shows six at most", () => {
    const bills = Array.from({ length: 8 }, (_, index) => bill(index, `2027-01-0${index + 1}`, "unpaid", null));
    const items = upcomingItems([], bills, inRon);
    expect(items).toHaveLength(6);
    expect(itemAt(items, 0).title).toBe("Bill 0");
  });
});

describe("the dashboard's guest totals", () => {
  const guest = (id: number, rsvp_status: Guest["rsvp_status"], table_id: number | null, children_count = 0) =>
    ({ id, rsvp_status, table_id, children_count }) as Guest;

  it("counts children with their parents, and who confirmed without a table that exists", () => {
    const guests = [guest(1, "yes", 1, 2), guest(2, "yes", null), guest(3, "yes", 9, 2), guest(4, "no", null, 1)];
    const totals = guestTotals(guests, [{ id: 1 }] as SeatingTable[]);
    expect(totals.coming).toMatchObject({ adults: 3, children: 4, total: 7 });
    expect(totals.notComing.total).toBe(2);
    expect(totals.notReplied.total).toBe(0);
    expect(totals.needsTable).toEqual({ adults: 2, children: 2, total: 4 });
  });
});

describe("how full the tables are", () => {
  const tables = (count: number) =>
    Array.from({ length: count }, (_, index) => ({
      id: index + 1,
      table_number: index + 1,
      capacity: 2,
    })) as SeatingTable[];
  const at = (table_id: number) => ({ table_id, children_count: 0 }) as Guest;
  const guests = [at(1), at(1), at(2)];

  it("draws every table while there are few", () => {
    const { drawn, full, empty } = tableGroups(tables(6), guests);
    expect(drawn.map(({ seated }) => seated)).toEqual([2, 1, 0, 0, 0, 0]);
    expect([full, empty]).toEqual([[], []]);
  });

  it("draws only the ones partly taken when there are many", () => {
    const { drawn, full, empty } = tableGroups(tables(7), guests);
    expect(drawn.map(({ table }) => table.id)).toEqual([2]);
    expect(full).toEqual([1]);
    expect(empty).toEqual([3, 4, 5, 6, 7]);
  });
});
