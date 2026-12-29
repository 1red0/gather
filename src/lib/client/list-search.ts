import { t } from "@/lib/i18n";

import type { ApiRecord } from "./api";
import { formatDate } from "./format";
import { matchesSearch } from "./guest-search";
import type { FieldConfig, ResourceConfig } from "./resources";

/** What a field shows on screen: a choice's label, a day as people write it. Empty for a tick box and for a link to another record. */
function shownValue(field: FieldConfig, value: unknown): string {
  if (value == null || value === "" || field.kind === "checkbox" || field.name.endsWith("_id")) return "";
  const choice = field.choices?.find(([stored]) => stored === value);
  if (choice) return choice[1];
  if (field.kind === "date") return formatDate(String(value));
  return typeof value === "object" ? "" : String(value);
}

/** What a record has besides its own fields: who a guest comes with and their table, a venue's fees, notes on payments. */
function extraText(record: ApiRecord): string[] {
  const fees: Array<{ name: string }> = Array.isArray(record.fees) ? record.fees : [];
  const payments: Array<{ note: string | null }> = Array.isArray(record.payments) ? record.payments : [];
  const table = record.table_id == null ? "" : t("Table {id}", { id: record.table_number ?? record.table_id });
  return [
    record.partner_label ?? "",
    table,
    ...fees.map((fee) => fee.name),
    ...payments.map((payment) => payment.note ?? ""),
  ];
}

/** Whether a list's record has what was typed in the search box, among the words people see and not in the stored codes. */
export function recordMatches(record: ApiRecord, config: Pick<ResourceConfig, "fields">, query: string): boolean {
  const shown = config.fields.map((field) => shownValue(field, record[field.name]));
  return matchesSearch([...shown, ...extraText(record)].join(" \n "), query);
}
