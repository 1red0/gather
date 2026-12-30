import type { ApiRecord } from "@/shared/client/api";
import { plainText } from "@/shared/client/format";
import { webLinkIn } from "@/shared/client/web-link";
import { knownAmount, readAmount, typedAmount } from "@/shared/client/money";

import type { FieldConfig } from "../resource-config";

/** What is typed in a form, by field: text until it is saved. */
export type Values = Partial<Record<string, string | boolean>>;

/** A plus-one or partner, filled in beside a guest. */
export interface PersonValues {
  name: string;
  menu_type: string;
  phone: string;
}
/** The menu is the usual one until they say otherwise, here or on their RSVP link. */
export const NOBODY: PersonValues = { name: "", menu_type: "standard", phone: "" };

function startValue(field: FieldConfig, raw: unknown): string | boolean {
  if (field.kind === "checkbox") return Boolean(raw);
  return field.kind === "amount" ? typedAmount(raw) : plainText(raw);
}

export function initialValues(fields: readonly FieldConfig[], record: ApiRecord | null): Values {
  return Object.fromEntries(
    fields.map((field) => [field.name, startValue(field, record?.[field.name] ?? field.default)]),
  );
}

/** The values with the amounts typed in them read, to calculate with. */
export const withAmounts = (fields: readonly FieldConfig[], values: Values): Record<string, unknown> => ({
  ...values,
  ...Object.fromEntries(
    fields.filter(({ kind }) => kind === "amount").map(({ name }) => [name, knownAmount(plainText(values[name]))]),
  ),
});

export function toPayloadValue(field: FieldConfig, value: string | boolean): unknown {
  if (field.kind === "checkbox") return Boolean(value);
  const raw = String(value).trim();
  if (!raw) return null;
  if (field.kind === "amount") return readAmount(raw);
  if (field.name === "table_id") return Number.parseInt(raw, 10);
  if (field.kind === "number") return field.integer ? Number.parseInt(raw, 10) : Number(raw);
  return field.kind === "url" ? webLinkIn(raw) : raw;
}

export const personPayload = ({ name, menu_type, phone }: PersonValues) => ({
  name: name.trim(),
  menu_type,
  phone: phone.trim() || null,
});
