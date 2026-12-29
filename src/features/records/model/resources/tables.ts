import { enumChoices } from "../choices";
import type { ResourceConfig } from "../resource-config";
import { notesField } from "./shared-fields";

export const tables: ResourceConfig = {
  key: "tables",
  title: "Tables",
  navLabel: "Tables",
  icon: "tables",
  phrases: {
    add: "Add table",
    edit: "Edit table",
    added: "Table added.",
    updated: "Table updated.",
    deleted: "Table deleted.",
    empty: "No tables yet",
    emptyHint: "Add your first table to get things moving.",
    details: "TABLE DETAILS",
  },
  endpoint: "/api/v1/tables",
  eyebrow: "A PLACE FOR EVERYONE",
  description: "Keep the seating plan comfortable and easy to scan.",
  columns: [
    ["id", "Table"],
    ["name", "Name"],
    ["table_type", "Type"],
    ["capacity", "Seats"],
    ["available_seats", "Available seats"],
  ],
  fields: [
    {
      name: "table_number",
      label: "Table number",
      kind: "number",
      integer: true,
      min: 1,
      max: 999,
      hint: "Leave empty for the next free number. Table 1 is the wedding party table.",
    },
    { name: "name", label: "Optional name" },
    {
      name: "table_type",
      label: "Table type",
      kind: "select",
      choices: enumChoices.table_type,
      default: "guests",
      required: true,
    },
    {
      name: "capacity",
      label: "Seat capacity",
      kind: "number",
      integer: true,
      min: 2,
      max: 15,
      default: 10,
      required: true,
      hint: "From 2 to 15 seats",
    },
    notesField,
  ],
};
