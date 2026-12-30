import { enumChoices } from "../choices";
import type { ResourceConfig } from "../resource-config";
import { bookingField, currencyField, rateField, paymentFields, teamMenuFields, notesField } from "./shared-fields";

export const entertainments: ResourceConfig = {
  key: "entertainments",
  title: "Entertainment",
  navLabel: "Entertainment",
  icon: "entertainment",
  phrases: {
    add: "Add entertainment",
    edit: "Edit entertainment",
    added: "Entertainment added.",
    updated: "Entertainment updated.",
    deleted: "Entertainment deleted.",
    empty: "No entertainment yet",
    emptyHint: "Add your first entertainment item to get things moving.",
    allFilter: "All entertainment",
    details: "ENTERTAINMENT DETAILS",
  },
  endpoint: "/api/v1/entertainments",
  eyebrow: "GIVE THE DAY ITS RHYTHM",
  description: "Organize music and all the little moments in between.",
  filter: "type",
  filterLabel: "Entertainment type",
  filterOptions: enumChoices.entertainment_type,
  columns: [
    ["type", "Category"],
    ["description", "Description"],
    ["price", "Price"],
    ["team_menus", "Team menus"],
    ["payment_status", "Payment"],
  ],
  fields: [
    { name: "type", label: "Category", kind: "select", choices: enumChoices.entertainment_type, required: true },
    {
      name: "description",
      label: "Description",
      kind: "textarea",
      wide: true,
      requiredWhen: { field: "type", value: "other", hint: "What it is." },
    },
    ...teamMenuFields,
    bookingField,
    currencyField,
    rateField,
    { name: "price", label: "Price", kind: "amount", money: true },
    ...paymentFields,
    notesField,
  ],
};
