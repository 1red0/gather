import { PAID_TABLES, type PaidTable } from "@/shared/domain/enums";
import { t } from "@/shared/i18n";

import { translateChoices } from "./choices";
import type { FieldConfig, ResourceConfig, ResourceKey, ResourcePhrases } from "./resource-config";
import { attires } from "./resources/attires";
import { dayMoments } from "./resources/day-moments";
import { decorations } from "./resources/decorations";
import { entertainments } from "./resources/entertainments";
import { guests } from "./resources/guests";
import { otherExpenses } from "./resources/other-expenses";
import { photoVideos } from "./resources/photo-videos";
import { tables } from "./resources/tables";
import { tasks } from "./resources/tasks";
import { venues } from "./resources/venues";

const definitions: Record<ResourceKey, ResourceConfig> = {
  guests,
  tables,
  venues,
  attires,
  decorations,
  entertainments,
  "photo-videos": photoVideos,
  "other-expenses": otherExpenses,
  tasks,
  "day-moments": dayMoments,
};

export const resourceKeys = Object.keys(definitions) as ResourceKey[];

const translateField = (field: FieldConfig): FieldConfig => ({
  ...field,
  label: t(field.label),
  hint: field.hint && t(field.hint),
  requiredWhen: field.requiredWhen && { ...field.requiredWhen, hint: t(field.requiredWhen.hint) },
  choices: field.choices && translateChoices(field.choices),
});

const MONEY_FIELDS = new Set([
  "price",
  "venue_pricing",
  "payment_status",
  "gift_amount",
  "gift_amount_eur",
  "currency",
  "drinks_price_mode",
  "fees",
  "payments",
  "planned_payments",
  "rate_on",
  "rest_rate_on",
]);

/** A list's screen for someone who doesn't see what things cost: no columns or fields about it. */
export const withoutMoney = (config: ResourceConfig): ResourceConfig => ({
  ...config,
  columns: config.columns.filter(([field]) => !MONEY_FIELDS.has(field)),
  fields: config.fields.filter(({ name, money }) => !money && !MONEY_FIELDS.has(name)),
});

/** The database table of a screen whose records cost money (and can have receipts); null for the others. */
export const paidTableOf = (key: ResourceKey): PaidTable | null =>
  PAID_TABLES.find((table) => table === key.replaceAll("-", "_")) ?? null;

/** A resource's screen configuration, in the current language. */
export function resource(key: ResourceKey): ResourceConfig {
  const config = definitions[key];
  return {
    ...config,
    title: t(config.title),
    navLabel: t(config.navLabel),
    eyebrow: t(config.eyebrow),
    description: t(config.description),
    filterLabel: config.filterLabel && t(config.filterLabel),
    filterOptions: config.filterOptions && translateChoices(config.filterOptions),
    columns: config.columns.map(([field, label]) => [field, t(label)] as const),
    fields: config.fields.map(translateField),
    phrases: Object.fromEntries(
      Object.entries<string>({ ...config.phrases }).map(([name, text]) => [name, t(text)]),
    ) as unknown as ResourcePhrases,
  };
}
