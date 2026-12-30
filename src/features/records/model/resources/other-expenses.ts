import { enumChoices } from "../choices";
import type { ResourceConfig } from "../resource-config";
import { bookingField, currencyField, rateField, paymentFields, notesField } from "./shared-fields";

export const otherExpenses: ResourceConfig = {
  key: "other-expenses",
  title: "Other expenses",
  navLabel: "Other expenses",
  icon: "other",
  phrases: {
    add: "Add expense",
    edit: "Edit expense",
    added: "Expense added.",
    updated: "Expense updated.",
    deleted: "Expense deleted.",
    empty: "No other expenses yet",
    emptyHint: "Add anything that is not a venue, attire, decor, entertainment or photo + video cost.",
    allFilter: "All categories",
    details: "EXPENSE DETAILS",
  },
  endpoint: "/api/v1/other-expenses",
  eyebrow: "EVERYTHING ELSE",
  description: "Costs that fit no other category, such as rings, invitations, transport or the hairdresser.",
  filter: "category",
  filterLabel: "Category",
  filterOptions: enumChoices.other_expense_category,
  columns: [
    ["category", "Category"],
    ["name", "Details"],
    ["description", "Description"],
    ["price", "Price"],
    ["payment_status", "Payment"],
  ],
  fields: [
    {
      name: "category",
      label: "Category",
      kind: "select",
      choices: enumChoices.other_expense_category,
      default: "other",
      required: true,
    },
    {
      name: "name",
      label: "Details",
      hint: "Optional, such as the shop or what exactly. Leave empty if the category says it all.",
      requiredWhen: { field: "category", value: "other", hint: "What the expense is for." },
    },
    bookingField,
    currencyField,
    rateField,
    { name: "price", label: "Price", kind: "amount", money: true },
    { name: "description", label: "Description", kind: "textarea", wide: true },
    {
      name: "link",
      label: "Link",
      kind: "url",
      wide: true,
      hint: "Such as the shop's page. It opens from the list.",
    },
    ...paymentFields,
    notesField,
  ],
};
