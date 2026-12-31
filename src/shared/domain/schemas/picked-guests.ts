import { z } from "zod";

import { RSVP_STATUSES } from "../enums";
import { IMPORTED_SIDES } from "./guest-import";

/** Guests changed or deleted at once. */
export const MOST_PICKED = 500;

const pickedIds = z.array(z.number().int().positive()).min(1).max(MOST_PICKED);

/** One thing changed for all of them. */
export const pickedChangeSchema = z.union([
  z.strictObject({ rsvp_status: z.enum(RSVP_STATUSES) }),
  z.strictObject({ guest_type: z.enum(["family", "friend"]) }),
  z.strictObject({ guest_side: z.enum(IMPORTED_SIDES) }),
  z.strictObject({ table_id: z.number().int().positive().nullable() }),
  z.strictObject({ attends_church: z.boolean() }),
  z.strictObject({ attends_city_hall: z.boolean() }),
]);

export const pickedGuestsChangeSchema = z.strictObject({ guest_ids: pickedIds, change: pickedChangeSchema });

export const pickedGuestsDeleteSchema = z.strictObject({ guest_ids: pickedIds });

export type PickedChange = z.infer<typeof pickedChangeSchema>;

export type PickedGuestsChange = z.infer<typeof pickedGuestsChangeSchema>;
