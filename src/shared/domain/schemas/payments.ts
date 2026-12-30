import { z } from "zod";

import { REFUSALS } from "../refusals";
import { ATTACHMENT_TYPE_LIST, MAX_ATTACHMENT_BYTES } from "../attachments";
import { CURRENCIES } from "../currency";
import { PAID_TABLES } from "../enums";
import { MAX_AMOUNT, MAX_PAYMENTS, MAX_PLANNED_PAYMENTS } from "../price";
import { day, optionalDate } from "./fields";

/** One payment as the couple enters it; the server adds that day's rate. */
export const paymentSchema = z.strictObject({
  /** An existing payment of this item; left out for a new one. */
  id: z.number().int().positive().optional(),
  paid_on: day,
  amount: z.number().positive(REFUSALS.paymentAboveZero).max(MAX_AMOUNT),
  currency: z.enum(CURRENCIES),
  note: z
    .string()
    .trim()
    .max(200)
    .nullish()
    .transform((value) => value || null),
});

/** One instalment that isn't paid yet, in the item's currency. */
const plannedPaymentSchema = z.strictObject({
  due_on: day,
  amount: z.number().positive(REFUSALS.paymentAboveZero).max(MAX_AMOUNT),
  note: z
    .string()
    .trim()
    .max(200)
    .nullish()
    .transform((value) => value || null),
});

/** Stored as a JSON list in the planned_payments column, soonest first; an empty list is stored as null. */
const plannedPaymentsSchema = z
  .array(plannedPaymentSchema)
  .max(MAX_PLANNED_PAYMENTS)
  .nullish()
  .transform((planned) =>
    planned?.length ? JSON.stringify(planned.toSorted((left, right) => left.due_on.localeCompare(right.due_on))) : null,
  );

export type PaymentInput = z.infer<typeof paymentSchema>;

/** A receipt about to be uploaded for an expense, or for one of its payments. */
export const attachmentSchema = z.strictObject({
  item_table: z.enum(PAID_TABLES),
  item_id: z.number().int().positive(),
  payment_id: z.number().int().positive().nullable().optional(),
  file_name: z.string().trim().min(1).max(200),
  content_type: z.enum(ATTACHMENT_TYPE_LIST, REFUSALS.fileKindNotKept),
  size: z.number().int().positive(REFUSALS.fileEmpty).max(MAX_ATTACHMENT_BYTES, REFUSALS.fileTooLarge),
});

export type AttachmentInput = z.infer<typeof attachmentSchema>;

/** The currency it is paid in, what has been paid so far, and when the rest is due. */
export const paymentShape = {
  currency: z.enum(CURRENCIES).optional(),
  /** The day whose BNR rate converts it between RON and EUR; null for today's rate. The server adds the rate. */
  rate_on: day.nullable().optional(),
  /** The same for what is left to pay: a day, "today", or null for the rate above. */
  rest_rate_on: z
    .union([z.literal("today"), day])
    .nullable()
    .optional(),
  /** Every payment: the list replaces the stored one. Left out, the payments stay as they are. */
  payments: z.array(paymentSchema).max(MAX_PAYMENTS).optional(),
  /** Every instalment still to pay: the list replaces the stored one. */
  planned_payments: plannedPaymentsSchema,
  /** When what the instalments don't cover is due. */
  due_date: optionalDate,
};
