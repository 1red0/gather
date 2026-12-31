import { z } from "zod";

import type { Guest } from "../../../features/guests/server/guest-model";
import type { Invitation } from "../../../features/guests/server/rsvp/invitation";
import {
  INVITATION_PLACES,
  CEREMONY_ANSWERS,
  CHILD_MENU_TYPES,
  GUEST_SIDES,
  GUEST_TYPES,
  INVITATION_DESIGNS,
  MENU_TYPES,
  RSVP_STATUSES,
} from "../../../shared/domain/enums";
import { placeShape } from "./event";
import { changeId, count, day, id, millis, number, palette, text, time } from "./fields";

// ---------------------------------------------------------------------------
// Guests and tables
// ---------------------------------------------------------------------------

const ceremonyAnswer = z.enum(CEREMONY_ANSWERS).nullable().describe("Null until they answer.");

const childrenMenus = z.array(z.enum(CHILD_MENU_TYPES)).describe("One for each child.");

export const guest = z.strictObject({
  id,
  name: z.string(),
  guest_type: z.enum(GUEST_TYPES),
  guest_side: z.enum(GUEST_SIDES),
  phone: text,
  partner_id: count.describe("The guest this one brings as their plus-one."),
  plus_one: z.boolean(),
  rsvp_status: z.enum(RSVP_STATUSES),
  table_id: count,
  menu_type: z.enum(MENU_TYPES),
  gift_amount: number.describe("The lei they gave."),
  gift_amount_eur: number.describe("The euros they gave, besides the lei."),
  rsvp_token: text.describe("The last part of their RSVP link, once they have one."),
  rsvp_responded_at: millis.nullable(),
  rsvp_by_link: z.boolean().describe("They answered through their RSVP link; false when the couple set the answer."),
  rsvp_sent: z.boolean().describe("The couple sent, copied or shared their invitation."),
  attends_church: z.boolean().describe("Invited to the church ceremony."),
  attends_city_hall: z.boolean().describe("Invited to the civil ceremony."),
  church_answer: ceremonyAnswer,
  city_hall_answer: ceremonyAnswer,
  children_count: z.int(),
  children_menus: childrenMenus,
  added_by_rsvp: z.boolean().describe("A plus-one their guest named on the RSVP link."),
  diet: text.describe("Allergies or a diet, for the restaurant."),
  notes: text,
  rsvp_message: text.describe("What they wrote to the couple with their answer."),
  rsvp_group_id: count.describe(
    "The guest whose RSVP link this one answers on, after one of the pair came and the other didn't.",
  ),
}) satisfies z.ZodType<Guest>;

export const changedGuests = z.strictObject({
  changed: z.int().describe("How many people it was about, plus-ones included."),
  change_id: changeId,
});

export const importedGuests = z.strictObject({
  added: z.int().describe("How many people joined the list, plus-ones included."),
  change_id: changeId,
});

export const rsvpToken = z.strictObject({ token: z.string().describe("The last part of the link, /rsvp/{token}.") });

export const rsvpInvitation = z.strictObject({
  guests: z
    .array(
      z.strictObject({
        id,
        name: z.string(),
        menu_type: z.enum(MENU_TYPES),
        diet: text,
        rsvp_status: z.enum(RSVP_STATUSES),
        always_attending: z.boolean(),
        coming: z
          .boolean()
          .describe("They come to the party or to a ceremony; true for everyone before the first answer."),
      }),
    )
    .describe("The people invited on this link."),
  responded_at: millis.nullable(),
  answered: z.boolean(),
  answered_by_couple: z.boolean().describe("The couple set the answer; nobody has answered on this link."),
  change_deadline: day.nullable().describe("The last day the link takes an answer."),
  can_change: z.boolean(),
  palette,
  card: z
    .strictObject({ design: z.enum(INVITATION_DESIGNS), names: z.string(), message: text })
    .nullable()
    .describe("What the link opens with; null opens the form."),
  couple: text.describe("Whose wedding it is; null while the couple is not on the guest list."),
  event: z.strictObject({ event_date: day.nullable(), event_time: time, ...placeShape }),
  questions_phone: text.describe("Whom to call with questions; null when the couple wrote no phone."),
  previous_date: day.nullable().describe("The party's date before it was changed, until these guests answer again."),
  places: z
    .array(z.strictObject({ kind: z.enum(INVITATION_PLACES), date: day.nullable(), time, ...placeShape }))
    .describe("In the order of the day."),
  ceremony_answers: z
    .strictObject({ church: ceremonyAnswer.optional(), city_hall: ceremonyAnswer.optional() })
    .describe("Holds only the ceremonies on this invitation."),
  children_count: z.int(),
  children_menus: childrenMenus,
  plus_one_allowed: z.boolean(),
  plus_one: z
    .strictObject({ id, name: z.string(), menu_type: z.enum(MENU_TYPES), diet: text, with_guest_id: id })
    .nullable()
    .describe("The plus-one named on this link, and the guest who brings them."),
  message: text,
}) satisfies z.ZodType<Invitation>;
