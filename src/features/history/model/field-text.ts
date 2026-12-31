/** The fields of a record as the history names them, and their values as people read them. */
import { formatDate, humanize, plainText } from "@/shared/client/format";
import { t, tn } from "@/shared/i18n";

import { choiceLabel } from "@/features/records/model/choices";
import type { FieldConfig, ResourceKey } from "@/features/records/model/resource-config";
import { resource, resourceKeys } from "@/features/records/model/resources";

export type Row = Record<string, unknown>;

/** What the ids in the history stand for: the title of a table, the name of a guest or a venue. */
export type Names = Record<"tables" | "guests" | "venues", ReadonlyMap<number, string>>;

/** Fields that belong to the app, or that another field already says. */
const HIDDEN_FIELDS = new Set([
  "id",
  "rsvp_responded_at",
  "rsvp_by_link",
  "rsvp_group_id",
  "previous_date",
  "date_changed_at",
  "first_steps_hidden",
  "item_table",
  "item_id",
  "plus_one",
  "plus_one_allowed",
  "children_allowed",
  "added_by_rsvp",
]);

/** Whether a field is worth a line; the children's menus say how many children there are. */
export const isShown = (field: string, row: Row): boolean =>
  !HIDDEN_FIELDS.has(field) && !(field === "children_count" && "children_menus" in row);

/** The list a database table is edited in, with its fields. */
function fieldsIn(table: string): readonly FieldConfig[] {
  const key = resourceKeys.find((name: ResourceKey) => name.replaceAll("-", "_") === table);
  return key ? resource(key).fields : [];
}

/** Fields that no form has, or that read better here in other words. */
const labelOf = (field: string): string | undefined =>
  ({
    partner_id: t("Comes with"),
    table_id: t("Table"),
    gift_amount: t("Gift"),
    gift_amount_eur: t("Gift in euros"),
    attends_church: t("Invited to the church"),
    attends_city_hall: t("Invited to City Hall"),
    rsvp_status: t("RSVP"),
    church_answer: t("Answer for the church"),
    city_hall_answer: t("Answer for City Hall"),
    children_menus: t("Children"),
    rsvp_message: t("Their message"),
    venue_id: t("Restaurant"),
    church_venue_id: t("Church"),
    city_hall_venue_id: t("City Hall"),
  })[field];

/** What a field is called, as in its form when it has one. */
export const fieldLabel = (table: string, field: string): string =>
  labelOf(field) ?? fieldsIn(table).find(({ name }) => name === field)?.label ?? humanize(field);

/** Which names an id is looked up in, and what to say when there is none. */
const nameLists = (field: string): [list: keyof Names, none: string, gone: string] | undefined => {
  if (field === "table_id") return ["tables", t("No table"), t("a deleted table")];
  if (field === "partner_id") return ["guests", t("nobody"), t("(deleted guest)")];
  return field.endsWith("venue_id") ? ["venues", t("Not set"), t("a deleted venue")] : undefined;
};

/** A list stored as text: the children's menus, a venue's fees. */
function listIn(value: unknown): unknown[] {
  try {
    const list: unknown = typeof value === "string" ? JSON.parse(value) : value;
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function childrenText(value: unknown): string {
  const menus = listIn(value);
  const vegetarian = menus.filter((menu) => menu === "vegetarian").length;
  const children = tn(menus.length, "{n} child", "{n} children");
  return vegetarian ? `${children} (${t("{n} vegetarian", { n: vegetarian })})` : children;
}

const feesText = (value: unknown): string =>
  (listIn(value) as Row[]).map(({ name, amount }) => `${plainText(name)} ${plainText(amount)}`.trim()).join(", ");

const planText = (value: unknown): string =>
  (listIn(value) as Row[])
    .map(({ due_on, amount }) => `${formatDate(plainText(due_on))}: ${plainText(amount)}`)
    .join(", ");

function otherText(value: unknown): string {
  if (typeof value !== "string") return plainText(value) || JSON.stringify(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return formatDate(value);
  return /^[a-z]+(_[a-z]+)*$/.test(value) ? humanize(value) : value;
}

const yesNo = (value: unknown) => (value ? t("Yes") : t("No"));
const answer = (value: unknown) => (value == null ? "—" : choiceLabel("rsvp_status", value));

/** Fields whose values are written in a way of their own. */
const WRITTEN: Record<string, (value: unknown) => string> = {
  attends_church: yesNo,
  attends_city_hall: yesNo,
  done: yesNo,
  rsvp_status: answer,
  church_answer: answer,
  city_hall_answer: answer,
  children_menus: childrenText,
  fees: (value) => feesText(value) || "—",
  planned_payments: (value) => planText(value) || "—",
};

/** What an id stands for. */
function nameText(value: unknown, names: Names, [list, none, gone]: [keyof Names, string, string]): string {
  return value == null ? none : (names[list].get(Number(value)) ?? gone);
}

/** A field's value as people read it: a name for an id, a choice by its label, yes or no for a tick. */
export function valueText(table: string, field: string, value: unknown, names: Names): string {
  const list = nameLists(field);
  if (list) return nameText(value, names, list);
  const written = WRITTEN[field];
  if (written) return written(value);
  if (value == null || value === "") return "—";
  const choices = fieldsIn(table).find(({ name }) => name === field)?.choices ?? [];
  return choices.find(([option]) => option === value)?.[1] ?? otherText(value);
}
