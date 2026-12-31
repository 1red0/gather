import { z } from "zod";

import type { CeremonyDetails, EventDetails } from "../../../features/event/server/event";
import { CURRENCIES } from "../../../shared/domain/currency";
import { INVITATION_DESIGNS } from "../../../shared/domain/enums";
import { FIRST_STEPS, type FirstSteps } from "../../../shared/domain/first-steps";
import type { WeddingBudget } from "../../../shared/domain/schemas/event";
import { changeId, count, day, lettering, look, material, palette, text, time } from "./fields";

// ---------------------------------------------------------------------------
// The event, its looks and its invitation
// ---------------------------------------------------------------------------

export const placeShape = { location_name: text, location_address: text, location_url: text.describe("A map link.") };

export const ceremony = z.strictObject({
  venue_id: count,
  date: day.nullable().describe("Null for the event's date."),
  time,
  ...placeShape,
}) satisfies z.ZodType<CeremonyDetails>;

export const eventDetails = z.strictObject({
  event_date: day.nullable(),
  event_time: time,
  venue_id: count,
  ...placeShape,
  church: ceremony,
  city_hall: ceremony,
}) satisfies z.ZodType<EventDetails>;

export const movedEvent = z.strictObject({ event: eventDetails, change_id: changeId });

export const chosenAppearance = z.strictObject({ palette, look, lettering, material });

export const chosenPalette = z.strictObject({ palette });

export const savedPalette = z.strictObject({ palette, change_id: changeId });

export const chosenLook = z.strictObject({ look });

export const savedLook = z.strictObject({ look, change_id: changeId });

export const chosenLettering = z.strictObject({ lettering });

export const savedLettering = z.strictObject({ lettering, change_id: changeId });

export const chosenMaterial = z.strictObject({ material });

export const savedMaterial = z.strictObject({ material, change_id: changeId });

const budgetShape = {
  amount: z.number().nullable().describe("The most to spend in all; null without a budget."),
  currency: z.enum(CURRENCIES),
};

export const weddingBudget = z.strictObject(budgetShape) satisfies z.ZodType<WeddingBudget>;

export const savedWeddingBudget = z.strictObject({ ...budgetShape, change_id: changeId });

const invitationShape = {
  design: z.enum(INVITATION_DESIGNS).nullable().describe("Null while links open the form directly."),
  names: text,
  message: text,
};

export const invitationSettings = z.strictObject({
  ...invitationShape,
  phone: text.describe("Whom guests call with questions, on every RSVP link."),
  suggested_names: text.describe("The bride's and groom's, from the guest list."),
  event_date: day.nullable(),
});

export const savedInvitation = z.strictObject({ ...invitationShape, change_id: changeId });

const hidden = z.boolean().describe("The couple put the list away.");

export const firstSteps = z.strictObject({
  done: z.array(z.enum(FIRST_STEPS)),
  hidden,
}) satisfies z.ZodType<FirstSteps>;

export const savedFirstSteps = z.strictObject({ hidden, change_id: changeId });
export const savedQuestionsPhone = z.strictObject({ phone: text, change_id: changeId });
