import { describe, expect, it } from "vitest";

import { convertedAmounts, firstAmount, typedCurrency } from "@/features/records/model/editor/currency-change";
import { initialState, type FormState } from "@/features/records/model/editor/form-state";
import { sectionsOf } from "@/features/records/model/editor/sections";
import type { ResourceKey } from "@/features/records/model/resource-config";
import { resource, withoutMoney } from "@/features/records/model/resources";
import { setCurrentLang } from "@/shared/i18n";

import type { ApiRecord } from "@/shared/client/api";

setCurrentLang("en");

const formOf = (key: ResourceKey, record: object | null = null): FormState =>
  initialState({ config: resource(key), record: record as ApiRecord | null, records: [], tables: [] });
const sections = (key: ResourceKey, form: FormState, config = resource(key)) => sectionsOf(config, config.fields, form);
const names = (fields: Array<{ name: string }> | undefined) => fields?.map(({ name }) => name);

describe("the sections of a form", () => {
  it("puts a venue's fields under their names, each once, with the rare ones folded", () => {
    const all = sections("venues", formOf("venues"));
    expect(all.map(({ title }) => title)).toEqual([null, "Contact", "Prices", "Payments", "Notes and files"]);
    const [about, , prices, payments] = all;
    expect(names(about?.fields)).toEqual(["name", "venue_type", "capacity"]);
    expect(names(prices?.fold?.fields)).toContain("price_menu_child");
    expect(prices?.fold?.used).toBe(false);
    expect(names(payments?.fold?.fields)).toEqual(["rate_on", "rest_rate_on"]);
    const shown = all.flatMap(({ fields, fold }) => [...fields, ...(fold?.fields ?? [])]);
    expect(names(shown)?.toSorted()).toEqual(names(resource("venues").fields)?.toSorted());
  });

  it("keeps the rates in sight in euros, and opens what is filled in", () => {
    const inEuros = sections("venues", formOf("venues", { currency: "EUR", price_menu_child: 100 }));
    expect(names(inEuros[2]?.fields)).toContain("rate_on");
    expect(names(inEuros[3]?.fields)).toContain("rest_rate_on");
    expect(inEuros[3]?.fold).toBeNull();
    expect(inEuros[2]?.fold?.used).toBe(true);
    const ofADay = sections("attires", formOf("attires", { currency: "RON", rate_on: "2026-06-10" }));
    expect(ofADay.find(({ key }) => key === "payments")?.fold?.used).toBe(true);
  });

  it("says nothing about money to who doesn't see it, and has one for the other lists", () => {
    const hidden = sections("attires", formOf("attires"), withoutMoney(resource("attires")));
    expect(hidden.map(({ key }) => key)).toEqual(["about", "contact", "payments", "papers"]);
    expect(names(hidden[2]?.fields)).toEqual(["due_date"]);
    expect(sections("tasks", formOf("tasks"))).toHaveLength(1);
  });
});

describe("another currency for amounts already typed", () => {
  const { fields } = resource("attires");
  const dress = {
    currency: "RON",
    price: 1000,
    planned_payments: [{ due_on: "2027-05-01", amount: 500, note: null }],
    payments: [{ id: 1, paid_on: "2026-06-10", amount: 100, currency: "RON", rate: 5, note: null }],
  };

  it("remembers what they were typed in until it is picked again or an amount is typed", () => {
    const form = formOf("attires", dress);
    expect(typedCurrency(fields, form, "currency", "EUR")).toBe("RON");
    const picked = { values: { ...form.values, currency: "EUR" }, typedIn: "RON" as const };
    expect(typedCurrency(fields, picked, "currency", "RON")).toBeNull();
    expect(typedCurrency(fields, picked, "description", "Silk")).toBe("RON");
    expect(typedCurrency(fields, picked, "price", "200")).toBeNull();
  });

  it("converts the price and what is planned, not the payments made", () => {
    const form = formOf("attires", dress);
    expect(firstAmount(fields, form)).toBe(1000);
    const picked: FormState = { ...form, values: { ...form.values, currency: "EUR" }, typedIn: "RON" };
    const converted = convertedAmounts(fields, picked, 5);
    expect(converted).toMatchObject({ typedIn: null, values: { price: "200" }, planned: [{ amount: "100" }] });
    expect(converted).not.toHaveProperty("payments");
    expect(convertedAmounts(fields, form, 5)).toEqual({});
  });

  it("has nothing to convert without an amount, and leaves empty ones empty", () => {
    const form = formOf("venues", { fees: [{ name: "Choir", amount: 300 }] });
    expect(firstAmount(resource("venues").fields, formOf("venues"))).toBeNull();
    expect(firstAmount(resource("venues").fields, form)).toBe(300);
    const converted = convertedAmounts(resource("venues").fields, { ...form, typedIn: "EUR" }, 5);
    expect(converted).toMatchObject({ values: { price_drinks: "" }, fees: [{ name: "Choir", amount: "1500" }] });
  });
});
