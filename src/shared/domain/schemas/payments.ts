import { z } from "zod";

import { REFUSALS } from "../refusals";
import { ATTACHMENT_TYPE_LIST, MAX_ATTACHMENT_BYTES } from "../attachments";
import { CURRENCIES } from "../currency";
import { PAID_TABLES } from "../enums";
import { MAX_AMOUNT, MAX_PAYMENTS } from "../price";
import { optionalDate } from "./fields";

/** One payment as the couple enters it; the server adds that day's rate. */
export const paymentSchema = z.strictObject({
  /** An existing payment of this item; left out for a new one. */
  id: z.number().int().positive().optional(),
  paid_on: z.iso.date(),
  amount: z.number().positive(REFUSALS.paymentAboveZero).max(MAX_AMOUNT),
  currency: z.enum(CURRENCIES),
  note: z
    .string()
    .trim()
    .max(200)
    .nullish()
    .transform((value) => value || null),
});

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
  rate_on: z.iso.date().nullable().optional(),
  /** The same for what is left to pay: a day, "today", or null for the rate above. */
  rest_rate_on: z
    .union([z.literal("today"), z.iso.date()])
    .nullable()
    .optional(),
  /** Every payment: the list replaces the stored one. Left out, the payments stay as they are. */
  payments: z.array(paymentSchema).max(MAX_PAYMENTS).optional(),
  due_date: optionalDate,
};
