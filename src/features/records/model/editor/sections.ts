/** The parts a long form is read in: what it is, how to reach them, what it costs, what was paid, and the papers. */
import { currencyOf } from "@/features/expenses/model/item-money";
import { plainText } from "@/shared/client/format";
import { t } from "@/shared/i18n";

import type { FieldConfig, ResourceConfig } from "../resource-config";
import { paidTableOf } from "../resources";
import type { FormState } from "./form-state";

/** Fields that few people need: out of the way until they are opened. */
export interface Fold {
  title: string;
  fields: FieldConfig[];
  /** Something is filled in there, so they are in sight from the start. */
  used: boolean;
}

export interface Section {
  key: "about" | "contact" | "prices" | "payments" | "papers";
  /** None for the first one: it is what the form is about. */
  title: string | null;
  fields: FieldConfig[];
  fold: Fold | null;
}

const CONTACT = ["address", "map_url", "vendor_name", "contact_phone", "contact_email", "contact_website"];
const PAYMENTS = ["payments", "planned_payments", "due_date"];
const RATES = ["rate_on", "rest_rate_on"];
const RARE_MENUS = ["price_menu_vegetarian", "price_menu_child", "price_menu_child_vegetarian", "price_menu_vendor"];

function sectionOf({ name, money }: FieldConfig): Section["key"] {
  if (CONTACT.includes(name)) return "contact";
  if (PAYMENTS.includes(name) || name === "rest_rate_on") return "payments";
  if (money || ["currency", "rate_on", "drinks_price_mode", "fees"].includes(name)) return "prices";
  return name === "notes" ? "papers" : "about";
}

const TITLES: Record<Section["key"], () => string | null> = {
  about: () => null,
  contact: () => t("Contact"),
  prices: () => t("Prices"),
  payments: () => t("Payments"),
  papers: () => t("Notes and files"),
};

const isFilledIn = ({ values, rate, restRate }: FormState, name: string): boolean => {
  if (name === "rate_on") return rate.mode !== "today";
  if (name === "rest_rate_on") return restRate.mode !== "same";
  return plainText(values[name]) !== "";
};

const foldOf = (title: string, names: string[], fields: FieldConfig[], form: FormState): Fold | null => {
  const inside = fields.filter(({ name }) => names.includes(name));
  return inside.length > 0 ? { title, fields: inside, used: inside.some(({ name }) => isFilledIn(form, name)) } : null;
};

/** The form's fields by section; a single one for the lists that cost nothing. */
export function sectionsOf(config: ResourceConfig, fields: FieldConfig[], form: FormState): Section[] {
  if (paidTableOf(config.key) === null) return [{ key: "about", title: null, fields, fold: null }];
  // In lei, the rates only say what it is in euros: they wait together, after the payments.
  const inRon = currencyOf(form.values) === "RON";
  const folds: Partial<Record<Section["key"], Fold | null>> = {
    prices: foldOf(t("Other menu prices: vegetarian, children, vendor teams"), RARE_MENUS, fields, form),
    payments: inRon ? foldOf(t("Exchange rates, for the amounts in euros"), RATES, fields, form) : null,
  };
  const folded = new Set(Object.values(folds).flatMap((fold) => fold?.fields ?? []));
  return (Object.keys(TITLES) as Array<Section["key"]>)
    .map((key) => ({
      key,
      title: TITLES[key](),
      fields: fields.filter((field) => sectionOf(field) === key && !folded.has(field)),
      fold: folds[key] ?? null,
    }))
    .filter(({ fields: own, fold }) => own.length > 0 || fold !== null);
}
