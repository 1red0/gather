/** Fields that several of the lists have. */
import { enumChoices } from "../choices";
import type { FieldConfig } from "../resource-config";

/** Whether it is booked or only an offer; asked before what it costs. */
export const bookingField: FieldConfig = {
  name: "booking_status",
  label: "Booking",
  kind: "select",
  choices: enumChoices.booking_status,
  default: "booked",
  required: true,
  hint: "Only what is booked counts in the budget. Add every offer you get, to compare them.",
};

/** Who it is from and how to reach them: the same on every vendor's form. */
export const contactFields: FieldConfig[] = [
  { name: "vendor_name", label: "Supplier's name", wide: true },
  { name: "contact_phone", label: "Contact phone", kind: "tel" },
  { name: "contact_email", label: "Contact email", kind: "email" },
];

/** The currency a venue, vendor or item is priced and paid in; asked before its prices. */
export const currencyField: FieldConfig = {
  name: "currency",
  label: "Currency",
  kind: "select",
  choices: enumChoices.currency,
  default: "RON",
  required: true,
  hint: "The currency you owe them in. Prices are typed in it.",
};

/** Which day's rate converts it between RON and EUR (RateEditor); follows the currency. */
export const rateField: FieldConfig = {
  name: "rate_on",
  label: "Exchange rate",
  hint: "Used to show the price in the other currency. Payments keep the rate of their own day.",
};

/** What has been paid to a vendor, and when the rest is due. */
export const paymentFields: FieldConfig[] = [
  {
    name: "payments",
    label: "Payments made",
    wide: true,
    hint: "Each payment counts at the BNR rate of its day, so what is left to pay doesn't move with the rate.",
  },
  {
    name: "planned_payments",
    label: "Planned instalments",
    wide: true,
    hint: "What you agreed to pay later, each with its date. The Dashboard and the Calendar show each one on its day, with its amount.",
  },
  { name: "rest_rate_on", label: "Exchange rate for what is left to pay" },
  {
    name: "due_date",
    label: "When the rest is due",
    kind: "date",
    hint: "For what the planned instalments don't cover; all of it when there are none.",
  },
];

/** Menus the restaurant serves a vendor's team; priced in the budget at the restaurant's rates. */
export const teamMenuFields: FieldConfig[] = [
  {
    name: "team_menus_standard",
    label: "Team menus · standard",
    kind: "number",
    integer: true,
    menuIcon: "standard",
    hint: "Meals the restaurant serves their team. Added to the restaurant's bill in the budget.",
  },
  {
    name: "team_menus_vegetarian",
    label: "Team menus · vegetarian",
    kind: "number",
    integer: true,
    menuIcon: "vegetarian",
  },
];

/** Private notes: for everyone with access to the wedding, never a guest. */
export const notesField: FieldConfig = {
  name: "notes",
  label: "Private notes",
  kind: "textarea",
  wide: true,
  hint: "Everyone with access to this wedding reads these; guests never do.",
};
