/** The lists that have no spreadsheet of their own, for the copy of the whole plan (everything.ts). */
import { pricedItems } from "@/features/expenses/model/priced-items";
import type { ApiRecord } from "@/shared/client/api";
import { type Cell, phoneCell, toCsv } from "@/shared/domain/csv";
import type { PaidRecord, PlannerData } from "@/shared/domain/records";
import { currentLang, t } from "@/shared/i18n";

import type { FieldConfig, ResourceKey } from "./resource-config";
import { resource, withoutMoney } from "./resources";

/** Something on one of the suppliers' lists, called as the budget calls it. */
export interface PlanItem {
  list: ResourceKey;
  item: string;
  record: PaidRecord;
}

/** Everything that can cost something, in the order of the budget. */
export const planItems = (data: PlannerData): PlanItem[] => [
  ...data.venues.map((record): PlanItem => ({ list: "venues", item: record.name, record })),
  ...pricedItems(data).map(({ resource: list, item, record }): PlanItem => ({ list, item, record })),
];

const isFee = (value: unknown): value is { name: string; amount: number } =>
  typeof value === "object" && value !== null && "name" in value && "amount" in value;

/** "Slujba 300, Corul 150" */
const feesText = (fees: unknown[]): string =>
  fees
    .filter(isFee)
    .map(({ name, amount }) => `${name} ${amount}`.trim())
    .join(", ");

function textOf({ kind, choices }: FieldConfig, value: string): Cell {
  if (kind === "tel") return phoneCell(value);
  return choices?.find(([choice]) => choice === value)?.[1] ?? value;
}

/** What a field holds, in words; a number stays one. */
function cellOf(field: FieldConfig, value: unknown): Cell {
  if (field.kind === "checkbox") return value ? t("Yes") : t("No");
  if (Array.isArray(value)) return feesText(value);
  if (typeof value === "number") return value;
  return typeof value === "string" ? textOf(field, value) : null;
}

/** Said in columns of their own; the rest of a list's fields share the last one. */
const COLUMNS = [
  "vendor_name",
  "contact_phone",
  "contact_email",
  "booking_status",
  "price",
  "currency",
  "due_date",
  "notes",
];
/** The payments have a file of their own, and a rate means nothing without its day's payments. */
const ELSEWHERE = new Set(["payments", "planned_payments", "rate_on", "rest_rate_on"]);

/** The fields of a list, for whoever sees its prices or not. */
const fieldsOf = (list: ResourceKey, showsMoney: boolean): FieldConfig[] =>
  (showsMoney ? resource(list) : withoutMoney(resource(list))).fields;

/** "Address: Str. Florilor 2; Guest capacity: 180" */
function otherDetails(fields: FieldConfig[], record: Record<string, unknown>, item: string): string {
  return fields
    .filter(({ name }) => !COLUMNS.includes(name) && !ELSEWHERE.has(name))
    .map((field) => ({ label: field.label, value: cellOf(field, record[field.name]) }))
    .filter(({ value }) => value !== null && value !== "" && value !== item)
    .map(({ label, value }) => `${label}: ${value}`)
    .join("; ");
}

/** Every place, supplier and item on the lists, with who to call and what was noted. */
export function suppliersCsv(data: PlannerData, showsMoney: boolean): string {
  // Decor has every shared field.
  const shared = fieldsOf("decorations", showsMoney);
  const columns = COLUMNS.flatMap((name) => shared.find((field) => field.name === name) ?? []);
  const labelOf = ({ name, label }: FieldConfig) => (name === "price" ? t("Price") : label);
  return toCsv(
    currentLang(),
    [t("List"), t("Name"), ...columns.map(labelOf), t("Other details")],
    planItems(data).map(({ list, item, record }) => {
      const values: Record<string, unknown> = { ...record };
      const fields = fieldsOf(list, showsMoney);
      return [
        resource(list).title,
        item,
        ...columns.map((field) => cellOf(field, values[field.name])),
        otherDetails(fields, values, item),
      ];
    }),
  );
}

/** What was paid and what is planned, one row for each. */
export function paymentsCsv(data: PlannerData): string {
  const rows = planItems(data).flatMap(({ list, item, record }): Cell[][] => [
    ...record.payments.map(({ paid_on, amount, currency, rate, note }) => [
      resource(list).title,
      item,
      t("Paid"),
      paid_on,
      amount,
      currency,
      rate,
      note,
    ]),
    ...record.planned_payments.map(({ due_on, amount, note }) => [
      resource(list).title,
      item,
      t("To pay"),
      due_on,
      amount,
      record.currency,
      null,
      note,
    ]),
  ]);
  return toCsv(
    currentLang(),
    [t("List"), t("Name"), t("Payment"), t("Date"), t("Amount"), t("Currency"), t("RON for 1 EUR"), t("Note")],
    rows,
  );
}

/** A list as its form has it, a column for each field. */
export function listCsv(list: ResourceKey, records: readonly ApiRecord[]): string {
  const { fields } = resource(list);
  return toCsv(
    currentLang(),
    fields.map(({ label }) => label),
    records.map((record) => fields.map((field) => cellOf(field, record[field.name]))),
  );
}
