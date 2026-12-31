import { z } from "zod";

import { REFUSALS } from "../refusals";
import { BUDGET_ACCESS, RECEIPT_ACCESS, USER_ROLES } from "../enums";
import { MAX_INVITE_NAME } from "../invites";
import { MAX_STORAGE_MB } from "../storage";
import { optionalDate, requiredText } from "./fields";

/** What an account may do (Members page). */
export const memberUpdateSchema = z
  .strictObject({
    role: z.enum(USER_ROLES).optional(),
    receipts: z.enum(RECEIPT_ACCESS).optional(),
    budget: z.enum(BUDGET_ACCESS).optional(),
  })
  .refine((change) => Object.values(change).some((value) => value !== undefined), REFUSALS.nothingToChange);

/** Someone new, whose first password the server makes, or someone who has an account. */
export const memberCreateSchema = z.strictObject({
  username: z.string().max(256),
  role: z.enum(USER_ROLES),
  receipts: z.enum(RECEIPT_ACCESS).default("none"),
  budget: z.enum(BUDGET_ACCESS).default("none"),
  existing_account: z.boolean().default(false),
});

/** What the person who uses an invite link may do, and who that is, to tell the links apart. */
export const inviteCreateSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .max(MAX_INVITE_NAME)
    .nullish()
    .transform((value) => value || null),
  role: z.enum(USER_ROLES),
  receipts: z.enum(RECEIPT_ACCESS).default("none"),
  budget: z.enum(BUDGET_ACCESS).default("none"),
});

const weddingName = requiredText.max(80);

export const weddingCreateSchema = z.strictObject({ name: weddingName, date: optionalDate });

export type WeddingInput = z.infer<typeof weddingCreateSchema>;

/** A wedding's new name, or its name typed again to delete it. */
export const weddingNameSchema = z.strictObject({ name: weddingName });

/** Who a wedding is offered to, with its name typed again. */
export const weddingOfferSchema = z.strictObject({ user_id: z.int().positive(), name: weddingName });

export type WeddingOffer = z.infer<typeof weddingOfferSchema>;

/** How much a wedding's receipts may take, in MB. The most depends on the total (features/attachments/server/storage.ts). */
export const storageLimitSchema = z.strictObject({ limit_mb: z.int().min(1).max(MAX_STORAGE_MB) });
