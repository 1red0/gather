// @vitest-environment happy-dom
/** Which payments the Budget page shows, and the one that comes next. */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LINES_PER_PAGE, useShownLines } from "@/features/expenses/hooks/useShownLines";
import { nextPayment, type PaymentLine } from "@/features/expenses/model/payment-report";

const due = (date: string | null, amount: number | null) => ({ date, amount, own: null, note: null, planned: null });

const line = (id: number, change: Partial<PaymentLine> = {}): PaymentLine => ({
  resource: "decorations",
  id,
  category: "Decor",
  item: `Item ${id}`,
  cost: 100,
  paid: 0,
  remaining: 100,
  above: 0,
  own_left: null,
  dues: [],
  due_date: null,
  confirmed_so_far: null,
  rates: [],
  status: "unpaid",
  ...change,
});

let root: Root;
let shown: Omit<ReturnType<typeof useShownLines>, "frame">;
const keep = (now: typeof shown) => {
  shown = now;
};

function Probe(props: { lines: PaymentLine[]; sort: Parameters<typeof useShownLines>[1]; linked: string | null }) {
  const { frame, ...rest } = useShownLines(props.lines, props.sort, props.linked);
  return createElement("section", { ref: frame, onClick: () => keep(rest) });
}

/** Renders the list and reads what it shows. */
async function show(
  lines: PaymentLine[],
  { sort = null, linked = null }: { sort?: Parameters<typeof useShownLines>[1]; linked?: string | null } = {},
) {
  await act(async () => root.render(createElement(Probe, { lines, sort, linked })));
  read();
}
const read = () => document.querySelector("section")!.click();
const press = async (change: () => void) => {
  await act(async () => change());
  read();
};
const ids = () => shown.page.items.map(({ id }) => id);
const onPhone = (matches: boolean) =>
  vi.stubGlobal("matchMedia", () => ({ matches, addEventListener: () => {}, removeEventListener: () => {} }));

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  document.body.innerHTML = "<div></div>";
  root = createRoot(document.querySelector("div")!);
  onPhone(false);
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});

describe("the payments that are shown", () => {
  const some = [line(1), line(2), line(3, { status: "paid" })];
  const many = Array.from({ length: LINES_PER_PAGE + 5 }, (_, index) => line(index + 1));

  it("keeps the paid ones behind a button on phones only", async () => {
    await show(some);
    expect(ids()).toEqual([1, 2, 3]);
    expect(shown.paid).toBeNull();
    await act(async () => root.render(null));
    onPhone(true);
    await show(some);
    expect(ids()).toEqual([1, 2]);
    await press(() => shown.paid!.toggle());
    expect(ids()).toEqual([1, 2, 3]);
  });

  it("shows them when a reminder leads to one, or when nothing else is left", async () => {
    onPhone(true);
    await show(some, { linked: "pay-decorations-3" });
    expect(ids()).toContain(3);
    await act(async () => root.render(null));
    await show([line(3, { status: "paid" })]);
    expect(ids()).toEqual([3]);
  });

  it("cuts a long list in pages, back to the first one in another order", async () => {
    await show(many);
    expect(shown.hasPages).toBe(true);
    await press(() => shown.goToPage(2));
    expect(ids()).toEqual([26, 27, 28, 29, 30]);
    await show(many, { sort: { field: "item", dir: "desc" } });
    expect(ids()[0]).toBe(30);
    await press(() => shown.toggleShowAll());
    expect(ids()).toHaveLength(30);
  });

  it("opens the page of the payment that a reminder leads to", async () => {
    await show(many, { linked: "pay-decorations-28" });
    expect(shown.page.page).toBe(2);
  });
});

describe("the next payment", () => {
  it("is the first with a date, an instalment too", () => {
    const lines = [
      line(1, { dues: [due(null, 5)] }),
      line(2, { dues: [due("2027-05-01", 10)] }),
      line(3, { dues: [due("2027-03-01", 20), due("2027-06-01", 30)] }),
    ];
    expect(nextPayment({ lines })).toEqual({ item: "Item 3", date: "2027-03-01", amount: 20 });
  });

  it("is none without a date", () => {
    expect(nextPayment({ lines: [line(1, { dues: [due(null, 5)] })] })).toBeNull();
  });
});
