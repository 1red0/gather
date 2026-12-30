import { z } from "zod";

import { REFUSALS } from "../refusals";
import {
  CEREMONIES,
  CHILD_MENU_TYPES,
  GUEST_SIDES,
  GUEST_TYPES,
  isCoupleType,
  MAX_CHILDREN,
  MENU_TYPES,
  RSVP_STATUSES,
} from "../enums";
import { money, optionalId, optionalMoney, optionalNotes, optionalPhone, phoneSchema, requiredText } from "./fields";

// ---------------------------------------------------------------------------
// Guests
// ---------------------------------------------------------------------------

export const childrenCount = z.number().int().min(0).max(MAX_CHILDREN);

/** One menu per child; its length is the number of children. */
export const childrenMenus = z.array(z.enum(CHILD_MENU_TYPES)).max(MAX_CHILDREN);

/** A first and a last name at least: the couple needs the plus-one's full name. */
export const fullNameSchema = z
  .string()
  .trim()
  .max(120)
  .refine((value) => /^\S+(\s+\S+)+$/.test(value), REFUSALS.fullNameNeeded);

export const guestPartnerCreateSchema = z.strictObject({
  name: requiredText,
  phone: optionalPhone,
  menu_type: z.enum(MENU_TYPES),
});

export const guestCreateSchema = z
  .strictObject({
    name: requiredText,
    guest_type: z.enum(GUEST_TYPES),
    guest_side: z.enum(GUEST_SIDES),
    phone: optionalPhone,
    partner_id: optionalId,
    plus_one: z.boolean().default(false),
    rsvp_status: z.enum(RSVP_STATUSES).default("pending"),
    table_id: optionalId,
    menu_type: z.enum(MENU_TYPES),
    gift_amount: optionalMoney,
    /** Left out: the couple and godparents attend, others don't. */
    attends_church: z.boolean().optional(),
    attends_city_hall: z.boolean().optional(),
    children_count: childrenCount.optional(),
    children_menus: childrenMenus.optional(),
    notes: optionalNotes,
    partner: guestPartnerCreateSchema.nullish().transform((value) => value ?? null),
  })
  .superRefine((guest, ctx) => {
    if (!guest.plus_one && guest.partner_id !== null) {
      ctx.addIssue({ code: "custom", message: "partner_id must be null when plus_one is false" });
    }
    if (isCoupleType(guest.guest_type) !== (guest.guest_side === "none")) {
      ctx.addIssue({
        code: "custom",
        message: REFUSALS.sideRequired,
      });
    }
  });

export const guestUpdateSchema = z.strictObject({
  name: requiredText.nullish(),
  guest_type: z.enum(GUEST_TYPES).nullish(),
  guest_side: z.enum(GUEST_SIDES).nullish(),
  phone: phoneSchema.nullish(),
  table_id: z.number().int().positive().nullish(),
  menu_type: z.enum(MENU_TYPES).nullish(),
  gift_amount: money.nullish(),
  attends_church: z.boolean().optional(),
  attends_city_hall: z.boolean().optional(),
  children_count: childrenCount.optional(),
  children_menus: childrenMenus.optional(),
  notes: optionalNotes.optional(),
  /** Only when a godparent becomes an ordinary guest: the answer they and their plus-one go on with, "pending" when left out. */
  rsvp_status: z.enum(RSVP_STATUSES).optional(),
});

export const guestPartnerAssignmentSchema = z
  .strictObject({
    partner_guest_id: optionalId,
    new_partner: guestPartnerCreateSchema.nullish().transform((value) => value ?? null),
    /** Which of their two answers the pair keeps. Left out: a yes or a no goes before "pending", then the guest's own. */
    rsvp_status: z.enum(RSVP_STATUSES).optional(),
  })
  .refine(
    (value) => (value.partner_guest_id === null) !== (value.new_partner === null),
    "Provide either an existing partner guest ID or new partner details",
  );

/** Whose table a guest gets, in return for theirs. */
export const seatSwapSchema = z.strictObject({ other_guest_id: z.number().int().positive() });

export const guestRsvpUpdateSchema = z.strictObject({
  status: z.enum(RSVP_STATUSES),
  /** False deletes the message that the guest or their plus-one left with the old answer. Left out, it stays. */
  keep_message: z.boolean().optional(),
});

/** Who attends a ceremony: exactly these guests (the couple always does). */
export const ceremonyGuestsSchema = z.strictObject({
  ceremony: z.enum(CEREMONIES),
  guest_ids: z.array(z.number().int().positive()).max(5000),
});

export type CeremonyGuests = z.infer<typeof ceremonyGuestsSchema>;

export type GuestCreate = z.infer<typeof guestCreateSchema>;

export type GuestUpdate = z.infer<typeof guestUpdateSchema>;

export type GuestPartnerCreate = z.infer<typeof guestPartnerCreateSchema>;

export type GuestRsvpUpdate = z.infer<typeof guestRsvpUpdateSchema>;

export type GuestPartnerAssignment = z.infer<typeof guestPartnerAssignmentSchema>;
