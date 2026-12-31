import { z } from "zod";

import { REFUSALS } from "../refusals";
import { CURRENCIES } from "../currency";
import { MAX_AMOUNT } from "../price";
import { day, optionalDate, optionalId, optionalTime } from "./fields";

/** The restaurant (venue_id) is where everyone goes; the ceremonies are optional. */
export const eventDetailsSchema = z.strictObject({
  event_date: optionalDate,
  event_time: optionalTime,
  venue_id: optionalId,
  church_venue_id: optionalId,
  church_date: optionalDate,
  church_time: optionalTime,
  city_hall_venue_id: optionalId,
  city_hall_date: optionalDate,
  city_hall_time: optionalTime,
});

export type EventDetailsInput = z.infer<typeof eventDetailsSchema>;

/** The event with its new date, and what goes along with it. */
export const eventMoveSchema = eventDetailsSchema.extend({
  event_date: day,
  move_due_dates: z.boolean().describe("Move the open tasks and the payments still ahead by as many days."),
  ask_again: z.boolean().describe("Everyone who answered gets back to no answer yet."),
});

export type EventMoveInput = z.infer<typeof eventMoveSchema>;

const pickedVenue = z.number().int().positive().nullable().optional();

/** Only the venues, each on its own: what is left out stays as it is. */
export const eventVenuesSchema = z
  .strictObject({ venue_id: pickedVenue, church_venue_id: pickedVenue, city_hall_venue_id: pickedVenue })
  .refine((picked) => Object.keys(picked).length > 0, REFUSALS.nothingToChange);

export type EventVenuesInput = z.infer<typeof eventVenuesSchema>;

/** The most the couple wants to spend in all; an amount of null takes the budget away. */
export const weddingBudgetSchema = z.strictObject({
  amount: z.number().positive(REFUSALS.budgetAboveZero).max(MAX_AMOUNT).nullable(),
  currency: z.enum(CURRENCIES),
});

export type WeddingBudget = z.infer<typeof weddingBudgetSchema>;

/** Whether the dashboard's list of first steps is put away. */
export const firstStepsSchema = z.strictObject({ hidden: z.boolean() });
