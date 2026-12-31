import { z } from "zod";

import { CEREMONY_ANSWERS, MAX_RSVP_MESSAGE_LENGTH, MENU_TYPES } from "../enums";
import { optionalDiet, personName } from "./fields";
import { childrenCount, childrenMenus } from "./guests";

/** A guest's own answer through their RSVP link. */
export const invitationResponseSchema = z.strictObject({
  /** Coming to the party at the restaurant. */
  status: z.enum(["yes", "no"]),
  /** Coming to each ceremony they are invited to; left out, it follows `status`. */
  ceremonies: z
    .strictObject({ church: z.enum(CEREMONY_ANSWERS).optional(), city_hall: z.enum(CEREMONY_ANSWERS).optional() })
    .default({}),
  /** Menu choice per guest ID on the invitation. */
  menus: z.record(z.string().regex(/^\d+$/), z.enum(MENU_TYPES)).default({}),
  /** Allergies or a diet per guest ID, for the restaurant; empty or null removes it, whoever is left out keeps theirs. */
  diets: z.record(z.string().regex(/^\d+$/), optionalDiet).default({}),
  /** Children coming along; left out, it stays as it was. */
  children: childrenCount.optional(),
  /** Each child's menu; its length is the number of children (then `children` may be left out). */
  children_menus: childrenMenus.optional(),
  /**
   * IDs of the people on the invitation (not a plus-one named here) who come
   * to at least one place; `status` and `ceremonies` are their answer, the
   * others answer no. Left out, everyone on the invitation comes.
   */
  coming: z.array(z.number().int().positive()).max(20).optional(),
  /**
   * The plus-one brought by the one guest who comes alone:
   * their name (the first one is enough), menu and allergies or diet, or null for none. Left out, it stays as it was.
   */
  plus_one: z
    .strictObject({ name: personName.max(120), menu_type: z.enum(MENU_TYPES), diet: optionalDiet.optional() })
    .nullish(),
  /** A message for the couple; empty or null removes it, left out it stays as it was. */
  message: z
    .string()
    .trim()
    .max(MAX_RSVP_MESSAGE_LENGTH)
    .nullish()
    .transform((value) => (value === undefined ? undefined : value || null)),
  /**
   * `responded_at` of the invitation this answer was written on. When someone
   * has answered since, the answer is refused; left out, it isn't checked.
   */
  seen_responded_at: z.int().nonnegative().nullish(),
});

export type InvitationResponse = z.infer<typeof invitationResponseSchema>;
