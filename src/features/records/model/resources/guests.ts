import { MAX_DIET_LENGTH } from "@/shared/domain/enums";

import { enumChoices } from "../choices";
import type { ResourceConfig } from "../resource-config";
import { notesField } from "./shared-fields";

export const guests: ResourceConfig = {
  key: "guests",
  title: "Guests",
  navLabel: "Guests",
  icon: "guests",
  phrases: {
    add: "Add guest",
    edit: "Edit guest",
    added: "Guest added.",
    updated: "Guest updated.",
    deleted: "Guest deleted.",
    empty: "No guests yet",
    emptyHint: "Add your first guest to get things moving.",
    allFilter: "All guests",
    details: "GUEST DETAILS",
  },
  endpoint: "/api/v1/guests",
  eyebrow: "THE PEOPLE WHO MAKE IT YOURS",
  description: "Keep your favorite people close and the details in order.",
  columns: [
    ["name", "Name"],
    ["guest_type", "Type"],
    ["guest_side", "Side"],
    ["rsvp_status", "RSVP"],
    ["menu_type", "Menu"],
    ["table_id", "Table"],
    ["ceremonies", "Ceremonies"],
  ],
  fields: [
    { name: "name", label: "Full name", required: true },
    { name: "guest_type", label: "Guest type", kind: "select", choices: enumChoices.guest_type, required: true },
    { name: "rsvp_status", label: "RSVP", kind: "select", choices: enumChoices.rsvp_status, required: true },
    { name: "guest_side", label: "Side", kind: "select", choices: enumChoices.guest_side, required: true },
    {
      name: "menu_type",
      label: "Menu",
      kind: "select",
      choices: enumChoices.menu_type,
      required: true,
      default: "standard",
    },
    { name: "phone", label: "Phone", kind: "tel" },
    { name: "table_id", label: "Table", kind: "select" },
    { name: "gift_amount", label: "Gift received (RON)", kind: "amount" },
    { name: "gift_amount_eur", label: "Gift received (EUR)", kind: "amount", hint: "For euros in the envelope." },
    { name: "attends_church", label: "Comes to the church", kind: "checkbox", default: false },
    { name: "attends_city_hall", label: "Comes to City Hall", kind: "checkbox", default: false },
    { name: "plus_one", label: "Bringing a plus-one", kind: "checkbox", default: false, createOnly: true },
    { name: "children_count", label: "Children coming", kind: "number", integer: true, default: 0 },
    {
      name: "diet",
      label: "Allergies or diet",
      wide: true,
      maxLength: MAX_DIET_LENGTH,
      hint: "For the restaurant: it is on the seating PDF and CSV. The guest sees it on their link and can change it.",
    },
    { ...notesField, hint: "Everyone with access to this wedding reads these; never shown on the guest's RSVP link." },
  ],
};
