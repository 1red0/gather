import { enumChoices } from "../choices";
import type { ResourceConfig } from "../resource-config";
import { bookingField, contactFields, currencyField, rateField, paymentFields, notesField } from "./shared-fields";

export const decorations: ResourceConfig = {
  key: "decorations",
  title: "Decor",
  navLabel: "Decor",
  icon: "decor",
  phrases: {
    add: "Add decor item",
    edit: "Edit decor item",
    added: "Decor item added.",
    updated: "Decor item updated.",
    deleted: "Decor item deleted.",
    empty: "No decor yet",
    emptyHint: "Add your first decor item to get things moving.",
    allFilter: "All decor",
    details: "DECOR DETAILS",
  },
  endpoint: "/api/v1/decorations",
  eyebrow: "MAKE THE SPACE YOURS",
  description: "Keep flowers, lighting, and finishing touches in one place.",
  filter: "decoration_type",
  filterLabel: "Decor type",
  filterOptions: enumChoices.decoration_type,
  columns: [
    ["name", "Details"],
    ["decoration_type", "Category"],
    ["quantity", "Quantity"],
    ["price", "Price per piece"],
    ["payment_status", "Payment"],
  ],
  fields: [
    {
      name: "decoration_type",
      label: "Category",
      kind: "select",
      choices: enumChoices.decoration_type,
      default: "other",
      required: true,
    },
    {
      name: "name",
      label: "Details",
      hint: "Optional, such as the model or colour. Leave empty if the category says it all.",
    },
    { name: "description", label: "Description", kind: "textarea", wide: true },
    { name: "quantity", label: "Quantity", kind: "number", integer: true, min: 1 },
    ...contactFields,
    bookingField,
    currencyField,
    rateField,
    { name: "price", label: "Price per piece", kind: "amount", money: true },
    ...paymentFields,
    notesField,
  ],
};
