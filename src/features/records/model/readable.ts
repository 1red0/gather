/** What a record says, line by line, for those who may only look: what is filled in, in words. */
import { describeChildMenus } from "@/features/seating/model/seating";
import type { ApiRecord } from "@/shared/client/api";
import { formatDate, plainText } from "@/shared/client/format";
import { formatAmount } from "@/shared/client/money";
import type { Currency } from "@/shared/domain/currency";
import type { PaidRecord, ShownGuest } from "@/shared/domain/records";
import { t, tn } from "@/shared/i18n";

import type { FieldConfig, ResourceConfig } from "./resource-config";
import { isEmpty } from "./record-text";

export interface ReadableLine {
  field: string;
  label: string;
  /** Each on a line of its own. */
  values: string[];
}

/** How the form works, not what the record says; or said by another line. */
const LEFT_OUT = new Set(["name", "title", "currency", "rate_on", "rest_rate_on", "drinks_price_mode", "plus_one"]);

const currencyOf = (record: ApiRecord): Currency => (record.currency === "EUR" ? "EUR" : "RON");

const listOf = <Item>(record: ApiRecord, field: string): Item[] =>
  Array.isArray(record[field]) ? (record[field] as Item[]) : [];

const joined = (...parts: Array<string | null>) => parts.filter(Boolean).join(" · ");

/** A guest's own lines; `null` says nothing. */
const GUEST_LINES: Partial<Record<string, (guest: ShownGuest) => string | null>> = {
  table_id: ({ table_id, table_number }) =>
    table_id === null ? t("No table") : t("Table {id}", { id: table_number ?? table_id }),
  children_count: (guest) =>
    guest.children_count > 0
      ? `${tn(guest.children_count, "{n} child", "{n} children")} · ${describeChildMenus(guest)}`
      : null,
};

/** The lists inside a record. */
const LISTS: Partial<Record<string, (record: ApiRecord) => string[]>> = {
  payments: (record) =>
    listOf<PaidRecord["payments"][number]>(record, "payments").map(({ amount, currency, paid_on, note }) =>
      joined(formatAmount(amount, currency), formatDate(paid_on), note),
    ),
  planned_payments: (record) =>
    listOf<PaidRecord["planned_payments"][number]>(record, "planned_payments").map(({ amount, due_on, note }) =>
      joined(formatAmount(amount, currencyOf(record)), formatDate(due_on), note),
    ),
  fees: (record) =>
    listOf<{ name: string; amount: number }>(record, "fees").map(({ name, amount }) =>
      joined(name, formatAmount(amount, currencyOf(record))),
    ),
};

const amountText = (field: FieldConfig, record: ApiRecord) =>
  formatAmount(Number(record[field.name]), field.money ? currencyOf(record) : "RON");

/** The kinds of field whose value isn't said as it is written; `null` says nothing. */
const KINDS: Partial<
  Record<NonNullable<FieldConfig["kind"]>, (field: FieldConfig, record: ApiRecord) => string | null>
> = {
  select: ({ name, choices }, record) =>
    choices?.find(([choice]) => choice === record[name])?.[1] ?? plainText(record[name]),
  amount: (field, record) => (Number(record[field.name]) ? amountText(field, record) : null),
  number: ({ name }, record) => (Number(record[name]) ? plainText(record[name]) : null),
  checkbox: ({ name }, record) => (record[name] ? t("Yes") : null),
  date: ({ name }, record) => formatDate(plainText(record[name])),
};

/** The value of a field with nothing special about it; null when there is nothing to say. */
function plainValue(field: FieldConfig, record: ApiRecord): string | null {
  const value = record[field.name];
  if (field.name === "done") return value ? t("Done") : t("To do");
  if (isEmpty(value)) return null;
  const say = field.kind && KINDS[field.kind];
  return say ? say(field, record) : plainText(value);
}

function valuesOf(field: FieldConfig, record: ApiRecord, isGuest: boolean): string[] {
  const list = LISTS[field.name];
  if (list) return list(record);
  const own = isGuest ? GUEST_LINES[field.name] : undefined;
  const value = own ? own(record as ShownGuest) : plainValue(field, record);
  return value ? [value] : [];
}

/** What is asked about a guest most comes first. */
const FIRST = ["rsvp_status", "menu_type", "table_id", "partner_label", "children_count", "phone"];

const place = ({ field }: ReadableLine) => {
  const at = FIRST.indexOf(field);
  return at < 0 ? FIRST.length : at;
};

/** Who a guest comes with, which no field of the form says by itself. */
const partnerLine = (record: ApiRecord): ReadableLine[] =>
  isEmpty(record.partner_label)
    ? []
    : [{ field: "partner_label", label: t("Plus-one"), values: [plainText(record.partner_label)] }];

/** The filled in fields of a record, in the order of its form; a guest's answer, menu and table first. */
export function readableLines({ key, fields }: ResourceConfig, record: ApiRecord): ReadableLine[] {
  const isGuest = key === "guests";
  const lines = fields
    .filter(({ name }) => !LEFT_OUT.has(name))
    .map((field) => ({ field: field.name, label: field.label, values: valuesOf(field, record, isGuest) }))
    .filter(({ values }) => values.length > 0);
  return isGuest ? [...lines, ...partnerLine(record)].sort((one, other) => place(one) - place(other)) : lines;
}
