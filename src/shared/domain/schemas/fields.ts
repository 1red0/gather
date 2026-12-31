/** The rules a field follows, shared by the schemas of every record. */
import { z } from "zod";

import { FIRST_DAY, LAST_DAY } from "../dates";
import { MAX_DIET_LENGTH } from "../enums";
import { MAX_AMOUNT } from "../price";
import { REFUSALS, type RefusalCode } from "../refusals";

// ---------------------------------------------------------------------------
// Shared field rules
// ---------------------------------------------------------------------------

/** Common phone formatting is allowed; 7-15 digits are required. */
export const phoneSchema = z
  .string()
  .trim()
  .refine((value) => /^\+?[0-9().\s-]+$/.test(value), REFUSALS.phoneCharacters)
  .refine((value) => {
    const digits = value.replace(/\D/g, "").length;
    return digits >= 7 && digits <= 15;
  }, REFUSALS.phoneDigits);

export const requiredText = z.string().trim().min(1, REFUSALS.empty);

/** A person's name, with one space between its words however it was typed. */
export const personName = requiredText.overwrite((value) => value.replace(/\s+/g, " "));

export const optionalText = z
  .string()
  .trim()
  .nullish()
  .transform((value) => value || null);

/** Who something is for or about, in a few words. */
export const MAX_NAME_LENGTH = 120;

export const optionalName = z
  .string()
  .trim()
  .max(MAX_NAME_LENGTH)
  .nullish()
  .transform((value) => value || null);

/** Private notes for the couple; never shown to guests. */
export const MAX_NOTES_LENGTH = 5000;

export const optionalNotes = z
  .string()
  .trim()
  .max(MAX_NOTES_LENGTH)
  .nullish()
  .transform((value) => value || null);

/** Allergies or a diet, on one line; empty or null for none. */
export const optionalDiet = z
  .string()
  .trim()
  .max(MAX_DIET_LENGTH)
  .nullish()
  .transform((value) => value?.replace(/\s+/g, " ") || null);

export const optionalPhone = phoneSchema.nullish().transform((value) => value ?? null);

export const optionalEmail = z
  .email(REFUSALS.notAnEmail)
  .nullish()
  .transform((value) => value ?? null);

/** A price, a fee or a gift. */
export const money = z.number().min(0).max(MAX_AMOUNT);

export const optionalMoney = money.nullish().transform((value) => value ?? null);

export const optionalCount = z
  .number()
  .int()
  .min(0)
  .nullish()
  .transform((value) => value ?? null);

export const optionalId = z
  .number()
  .int()
  .positive()
  .nullish()
  .transform((value) => value ?? null);

/** A calendar date as YYYY-MM-DD. */
export const day = z.iso.date().refine((value) => value >= FIRST_DAY && value <= LAST_DAY, REFUSALS.yearNotLikely);

export const optionalDate = day.nullish().transform((value) => value ?? null);

/** The page of a list, from the query string. */
export const paginationSchema = z.object({
  offset: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(1000).default(25),
});

/**
 * Turns a create schema's shape into an update shape: every field becomes
 * optional, and only fields present in the request body are returned.
 * Shapes passed here must not contain `.default(...)`: a default would be
 * applied to absent fields and overwrite stored values on PATCH.
 */
export function updateShape<T extends z.ZodRawShape>(shape: T) {
  return Object.fromEntries(
    Object.entries(shape).map(([key, schema]) => [key, (schema as z.ZodType).optional()]),
  ) as unknown as { [K in keyof T]: z.ZodOptional<T[K]> };
}

// ---------------------------------------------------------------------------
// Vendors and items
// ---------------------------------------------------------------------------

/** A web link people open from the app: only http(s), so it can't run script. */
export const optionalWebLink = (refusal: RefusalCode) =>
  z
    .url({ protocol: /^https?$/, error: REFUSALS[refusal] })
    .max(2000)
    .nullish()
    .transform((value) => value ?? null);

// ---------------------------------------------------------------------------
// Event details: replaced as a whole (PUT), so no field is left unset.
// ---------------------------------------------------------------------------

export const requiredTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, REFUSALS.timeFormat);

export const optionalTime = requiredTime.nullish().transform((value) => value ?? null);
