import { feePayload } from "@/features/expenses/model/fee-drafts";
import { currencyOf } from "@/features/expenses/model/item-money";
import { reachesDue } from "@/features/expenses/model/payment-drafts";
import { hasPrice, wholePrice } from "@/shared/domain/price";

import { t } from "@/shared/i18n";

import type { FieldConfig } from "../resource-config";
import { paidTableOf } from "../resources";
import { decorRules } from "./decor-rules";
import type { FormRules, FormState, GiftMoney, Subject } from "./form-state";
import { followGuest, guestRules } from "./guest-rules";
import { followTable, tableRules } from "./table-rules";
import { withAmounts, type Values } from "./values";
import { venueRules } from "./venue-rules";

const NO_RULES: FormRules = { hidden: [], fixed: {}, locked: [], choices: {}, hints: {}, always: [] };

/** The rules of the form as it is filled in now. */
export function rulesOf(subject: Subject, form: FormState, money: GiftMoney): FormRules {
  const own = {
    guests: () => guestRules(subject, form, money),
    tables: () => tableRules(subject, form.values),
    venues: () => venueRules(form.values),
    // An hour says nothing without its day.
    tasks: () => ({ hidden: form.values.due_date ? [] : ["due_time"] }),
    decorations: () => decorRules(withAmounts(subject.config.fields, form.values)),
  };
  const { key } = subject.config;
  const rules = { ...NO_RULES, ...(key in own && own[key as keyof typeof own]()) };
  if (!reachesDue(form.payments, form.values.due_date)) return rules;
  // Left as it is, the date would keep saying that the payment is late.
  const due_date = t("You added a payment on or after this date. When is the next one? Clear it if there is none yet.");
  return { ...rules, hints: { ...rules.hints, due_date } };
}

/** The values after one change, with what it fills in or clears elsewhere. */
export function changed(subject: Subject, before: Values, name: string, value: string | boolean): Values {
  const values = { ...before, [name]: value };
  if (subject.config.key === "tables" && name === "table_type") return followTable(values, before);
  if (subject.config.key === "guests" && name === "guest_type") return followGuest(values, before, subject);
  return values;
}

export const valueOf = (rules: FormRules, values: Values, name: string): string | boolean =>
  rules.fixed[name] ?? values[name] ?? "";

/** What the price filled in means for the payments: whether there is one, so that they can be added, and what it all comes to. */
export function pricing({ config }: Subject, { values, fees }: FormState): { priced: boolean; price: number | null } {
  const table = paidTableOf(config.key);
  if (table === null) return { priced: false, price: null };
  const item = { ...withAmounts(config.fields, values), fees: feePayload(fees) };
  return { priced: hasPrice(table, item), price: wholePrice(table, item) };
}

/** The field as the form shows it now: some are required, or explained, only for one choice of another. */
export function shownField(field: FieldConfig, values: Values, rules: FormRules): FieldConfig {
  const { requiredWhen: when } = field;
  return {
    ...field,
    ...(when && values[when.field] === when.value ? { required: true, hint: when.hint } : {}),
    ...(field.money && { label: `${field.label} (${currencyOf(values)})` }),
    ...(field.name in rules.hints && { hint: rules.hints[field.name] }),
  };
}
