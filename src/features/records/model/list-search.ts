import type { ShownGuest, Venue } from "@/shared/domain/records";
import { t } from "@/shared/i18n";

import type { ApiRecord } from "@/shared/client/api";
import { formatDate, plainText } from "@/shared/client/format";
import { matchesSearch } from "@/features/guests/model/guest-search";
import type { FieldConfig, ResourceConfig } from "./resource-config";

/** What a field shows on screen: a choice's label, a day as people write it. Empty for a tick box and for a link to another record. */
function shownValue(field: FieldConfig, value: unknown): string {
  // An answer has a filter: "da" is for the names with it, not for everyone who said yes.
  const isLeftOut = field.kind === "checkbox" || field.name === "rsvp_status" || field.name.endsWith("_id");
  if (value == null || value === "" || isLeftOut) return "";
  const choice = field.choices?.find(([stored]) => stored === value);
  if (choice) return choice[1];
  const text = plainText(value);
  return field.kind === "date" ? formatDate(text) : text;
}

/** A phone number as it may be typed: its digits alone, with 0 in front and with Romania's 40. */
function phoneDigits(value: unknown): string {
  const digits = plainText(value).replace(/\D/g, "").replace(/^00/, "");
  const national = digits.replace(/^40(?=\d{9}$)/, "0");
  return national.length === 10 ? `${national} +4${national}` : digits;
}

/** What a record has besides its own fields: who a guest comes with and their table, a venue's fees, notes on payments. */
function extraText(record: ApiRecord): string[] {
  const { fees = [], payments = [] } = record as Partial<Venue>;
  const { partner_label, table_id, table_number } = record as Partial<ShownGuest>;
  const table = table_id == null ? "" : t("Table {id}", { id: table_number ?? table_id });
  return [partner_label ?? "", table, ...fees.map((fee) => fee.name), ...payments.map((payment) => payment.note ?? "")];
}

/** Whether a list's record has what was typed in the search box, among the words people see and not in the stored codes. */
export function recordMatches(record: ApiRecord, config: Pick<ResourceConfig, "fields">, query: string): boolean {
  const shown = config.fields.map((field) => shownValue(field, record[field.name]));
  const phones = config.fields.map(({ name, kind }) => (kind === "tel" ? phoneDigits(record[name]) : ""));
  return matchesSearch([...shown, ...phones, ...extraText(record)].join(" \n "), query);
}
