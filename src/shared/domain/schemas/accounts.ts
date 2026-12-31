import { z } from "zod";

import { USER_ROLES } from "../enums";
import { MAX_STORAGE_MB } from "../storage";
import { MAX_WEDDINGS_PER_ACCOUNT } from "../wedding-limit";
import { optionalText } from "./fields";

/** What the master account lets someone do in a wedding. */
export const accountAccessSchema = z.strictObject({ role: z.enum(USER_ROLES) });

/** A new account in no wedding, made by the master account; the server makes its first password. */
export const accountCreateSchema = z.strictObject({ username: z.string().max(256) });

const weddingLimit = z.int().min(1).max(MAX_WEDDINGS_PER_ACCOUNT);

/** How many weddings an account may own, unless it has a limit of its own. */
export const weddingLimitSchema = z.strictObject({ limit: weddingLimit });

/** What the master account changes about an account, one thing at a time; null removes the email, or brings the usual limit back. */
export const accountUpdateSchema = z.union([
  z.strictObject({ email: z.string().max(1024).nullable() }),
  z.strictObject({ wedding_limit: weddingLimit.nullable() }),
  z.strictObject({ blocked: z.boolean() }),
]);

/** Weddings that would have nobody to manage them, each with the member who takes it over. */
export const leaveWeddingsSchema = z
  .array(z.strictObject({ id: z.int().positive(), user_id: z.int().positive() }))
  .max(10_000);

/** What goes with deleting somebody's account. */
export const accountRemovalSchema = z.strictObject({ leave_weddings: leaveWeddingsSchema });

/** How much all the weddings' receipts may take together. */
export const storageTotalSchema = z.strictObject({ total_mb: z.int().min(1).max(MAX_STORAGE_MB) });

/** Who runs the app and where to write to them, as the privacy notice shows it. */
export const contactSchema = z.strictObject({
  name: optionalText.pipe(z.string().max(120).nullable()),
  email: z.string().trim().pipe(z.email().max(254)),
});

export type ContactInput = z.infer<typeof contactSchema>;
