/** What a record says to someone who may only look. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { readableLines } from "@/features/records/model/readable";
import { resource } from "@/features/records/model/resources";
import type { ApiRecord } from "@/shared/client/api";
import { DEFAULT_LANG, setCurrentLang } from "@/shared/i18n";

import { aGuest, anEntertainment, aTask, aVenue } from "../support/records";

beforeAll(() => setCurrentLang("en"));
afterAll(() => setCurrentLang(DEFAULT_LANG));

const said = (key: Parameters<typeof resource>[0], record: ApiRecord) =>
  Object.fromEntries(readableLines(resource(key), record).map(({ field, values }) => [field, values]));

describe("a guest, to read", () => {
  const guest = aGuest({
    name: "Ana",
    rsvp_status: "yes",
    menu_type: "vegetarian",
    table_id: 9,
    table_number: 2,
    partner_label: "Comes with Dan",
    children_count: 2,
    children_menus: ["child", "vegetarian"],
    phone: "0700 000 000",
  });

  it("starts with the answer, the menu, the table, who comes along and the phone", () => {
    const lines = readableLines(resource("guests"), guest);
    expect(lines.slice(0, 6).map(({ field }) => field)).toEqual([
      "rsvp_status",
      "menu_type",
      "table_id",
      "partner_label",
      "children_count",
      "phone",
    ]);
    expect(said("guests", guest)).toMatchObject({
      table_id: ["Table 2"],
      partner_label: ["Comes with Dan"],
      children_count: ["2 children · 1 children's standard menu, 1 vegetarian"],
    });
  });

  it("says that there is no table yet, and nothing about what isn't filled in", () => {
    const lines = said("guests", aGuest({ name: "Dan" }));
    expect(lines.table_id).toEqual(["No table"]);
    for (const field of ["name", "phone", "notes", "children_count", "gift_amount", "attends_church"])
      expect(lines).not.toHaveProperty(field);
  });
});

describe("anything else, to read", () => {
  it("lists payments and instalments, each on its line, in the money they are in", () => {
    const band = anEntertainment({
      vendor_name: "Band",
      price: 1000,
      currency: "EUR",
      payments: [{ id: 1, rate: 5, amount: 500, currency: "RON", paid_on: "2027-01-05", note: "deposit" }],
      planned_payments: [{ amount: 300, due_on: "2027-03-01", note: "" }],
    });
    const lines = said("entertainments", band);
    expect(lines.price?.[0]).toMatch(/1,000.*EUR|€.*1,000/);
    expect(lines.payments).toHaveLength(1);
    expect(lines.payments?.[0]).toMatch(/500.* · .*2027 · deposit$/);
    expect(lines.planned_payments?.[0]).not.toMatch(/· $/);
    expect(lines).not.toHaveProperty("currency");
  });

  it("names each fee of a church", () => {
    const church = aVenue({ venue_type: "church", fees: [{ name: "Choir", amount: 300 }] });
    expect(said("venues", church).fees?.[0]).toMatch(/^Choir · .*300/);
  });

  it("says whether a task is done, and its day", () => {
    expect(said("tasks", aTask({ title: "Call", done: false, due_date: "2027-03-01" })).done).toEqual(["To do"]);
    const done = said("tasks", aTask({ title: "Call", done: true, due_date: "2027-03-01" }));
    expect(done.done).toEqual(["Done"]);
    expect(done.due_date?.[0]).toContain("2027");
  });
});
