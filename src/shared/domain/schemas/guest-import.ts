import { z } from "zod";

import { MENU_TYPES, RSVP_STATUSES } from "../enums";
import { optionalDiet, optionalNotes, optionalPhone, personName } from "./fields";
import { childrenCount, guestPartnerCreateSchema } from "./guests";

/** The bride and groom are added on their own, as a pair. */
export const IMPORTED_TYPES = ["family", "friend", "godparent"] as const;
export const IMPORTED_SIDES = ["bride", "groom", "both"] as const;

/** Guests added at once, each perhaps with a plus-one. */
export const MOST_IMPORTED = 500;

const importedGuestSchema = z.strictObject({
  name: personName,
  guest_type: z.enum(IMPORTED_TYPES),
  guest_side: z.enum(IMPORTED_SIDES),
  menu_type: z.enum(MENU_TYPES),
  phone: optionalPhone,
  children_count: childrenCount.default(0),
  rsvp_status: z.enum(RSVP_STATUSES).default("pending"),
  diet: optionalDiet,
  attends_church: z.boolean().default(false),
  attends_city_hall: z.boolean().default(false),
  notes: optionalNotes,
  partner: guestPartnerCreateSchema.nullish().transform((value) => value ?? null),
});

export const guestImportSchema = z.strictObject({
  guests: z.array(importedGuestSchema).min(1).max(MOST_IMPORTED),
});

export type ImportedGuest = z.infer<typeof importedGuestSchema>;

export type GuestImport = z.infer<typeof guestImportSchema>;
