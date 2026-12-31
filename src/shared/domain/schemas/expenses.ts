import { z } from "zod";

import { REFUSALS } from "../refusals";
import {
  ATTIRE_CATEGORIES,
  ATTIRE_TYPES,
  BOOKING_STATUSES,
  DECORATION_TYPES,
  ENTERTAINMENT_TYPES,
  OTHER_EXPENSE_CATEGORIES,
  PHOTO_VIDEO_TYPES,
} from "../enums";
import {
  optionalCount,
  optionalEmail,
  optionalMoney,
  optionalNotes,
  optionalPhone,
  optionalText,
  optionalWebLink,
  updateShape,
} from "./fields";
import { paymentShape } from "./payments";

/** What every vendor and item has, on top of what venues have too. */
const purchaseShape = {
  booking_status: z.enum(BOOKING_STATUSES).optional(),
  /** The supplier or the shop. */
  vendor_name: optionalText,
  contact_phone: optionalPhone,
  contact_email: optionalEmail,
  ...paymentShape,
};

const attireShape = {
  attire_type: z.enum(ATTIRE_TYPES),
  attire_category: z.enum(ATTIRE_CATEGORIES),
  description: optionalText,
  price: optionalMoney,
  notes: optionalNotes,
  ...purchaseShape,
};

export const attireCreateSchema = z.strictObject({
  ...attireShape,
  attire_category: attireShape.attire_category.default("other"),
});

export const attireUpdateSchema = z.strictObject(updateShape(attireShape));

const decorationShape = {
  /** Optional: the category names the item when it is empty (stored as ""). */
  name: z
    .string()
    .trim()
    .nullish()
    .transform((value) => value ?? ""),
  description: optionalText,
  price: optionalMoney,
  quantity: z
    .number()
    .int()
    .min(1)
    .nullish()
    .transform((value) => value ?? null),
  decoration_type: z.enum(DECORATION_TYPES),
  notes: optionalNotes,
  ...purchaseShape,
};

export const decorationCreateSchema = z.strictObject({
  ...decorationShape,
  decoration_type: decorationShape.decoration_type.default("other"),
});

export const decorationUpdateSchema = z.strictObject(updateShape(decorationShape));

/** Menus the restaurant serves a vendor's team (band, photographers…). */
const teamMenusShape = {
  team_menus_standard: optionalCount,
  team_menus_vegetarian: optionalCount,
};

const entertainmentShape = {
  type: z.enum(ENTERTAINMENT_TYPES),
  description: optionalText,
  price: optionalMoney,
  ...teamMenusShape,
  notes: optionalNotes,
  ...purchaseShape,
};

export const entertainmentCreateSchema = z.strictObject(entertainmentShape);

export const entertainmentUpdateSchema = z.strictObject(updateShape(entertainmentShape));

const photoVideoShape = {
  type: z.enum(PHOTO_VIDEO_TYPES),
  description: optionalText,
  contact_website: optionalText,
  price: optionalMoney,
  ...teamMenusShape,
  notes: optionalNotes,
  ...purchaseShape,
  // As free as it was before the other vendors had one, so what is saved can still be sent back.
  contact_phone: optionalText,
};

export const photoVideoCreateSchema = z.strictObject(photoVideoShape);

export const photoVideoUpdateSchema = z.strictObject(updateShape(photoVideoShape));

// ---------------------------------------------------------------------------
// Other expenses (anything outside the vendor categories)
// ---------------------------------------------------------------------------

const otherExpenseShape = {
  /** The category names the expense when it is empty (stored as ""); only "other" needs it. */
  name: z
    .string()
    .trim()
    .nullish()
    .transform((value) => value ?? ""),
  category: z.enum(OTHER_EXPENSE_CATEGORIES),
  description: optionalText,
  /** A page about it, such as the shop's. */
  link: optionalWebLink("webLink"),
  price: optionalMoney,
  notes: optionalNotes,
  ...purchaseShape,
};

/** "Other" doesn't say what the money is for, so its details can't be empty. */
export const lacksExpenseDetails = (expense: { category?: unknown; name?: unknown }) =>
  expense.category === "other" && !expense.name;

export const otherExpenseCreateSchema = z
  .strictObject({ ...otherExpenseShape, category: otherExpenseShape.category.default("other") })
  .refine((expense) => !lacksExpenseDetails(expense), { path: ["name"], error: REFUSALS.detailsNeeded });

/** The service checks the details of "other": they may be stored already. */
export const otherExpenseUpdateSchema = z.strictObject(updateShape(otherExpenseShape));
