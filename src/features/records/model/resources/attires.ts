import { enumChoices } from "../choices";
import type { ResourceConfig } from "../resource-config";
import { bookingField, contactFields, currencyField, rateField, paymentFields, notesField } from "./shared-fields";

export const attires: ResourceConfig = {
  key: "attires",
  title: "Attire",
  navLabel: "Attire",
  icon: "attire",
  phrases: {
    add: "Add attire item",
    edit: "Edit attire item",
    added: "Attire item added.",
    updated: "Attire item updated.",
    deleted: "Attire item deleted.",
    empty: "No attire yet",
    emptyHint: "Add your first attire item to get things moving.",
    allFilter: "All attire types",
    details: "ATTIRE DETAILS",
  },
  endpoint: "/api/v1/attires",
  eyebrow: "THE LOOK AND FEEL",
  description: "Track the outfits and details that bring the day together.",
  filter: "attire_type",
  filterLabel: "Attire type",
  filterOptions: enumChoices.attire_type,
  columns: [
    ["description", "Details"],
    ["attire_category", "Category"],
    ["attire_type", "For"],
    ["price", "Price"],
    ["payment_status", "Payment"],
  ],
  fields: [
    {
      name: "attire_category",
      label: "Category",
      kind: "select",
      choices: enumChoices.attire_category,
      default: "other",
      required: true,
    },
    { name: "attire_type", label: "For", kind: "select", choices: enumChoices.attire_type, required: true },
    {
      name: "description",
      label: "Details",
      wide: true,
      hint: "Optional, such as the model or colour. Leave empty if the category says it all.",
    },
    ...contactFields,
    bookingField,
    currencyField,
    rateField,
    { name: "price", label: "Price", kind: "amount", money: true },
    ...paymentFields,
    notesField,
  ],
};
