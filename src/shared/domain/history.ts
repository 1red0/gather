/** What the history can be narrowed to, on its page and in the API. */
import { z } from "zod";

import { PAID_TABLES } from "./enums";

/** The name under which guests' own answers are in the history. */
export const RSVP_ACTOR = "RSVP link";

const ABOUTS = ["guests", "answers", "tables", "money", "tasks", "event"] as const;
export type HistoryAbout = (typeof ABOUTS)[number];

/** Which records each choice is about; guests' answers go by who made them. */
export const HISTORY_ABOUT = {
  guests: ["guests"],
  answers: ["guests"],
  tables: ["tables", "room_plan", "room_features"],
  money: [...PAID_TABLES, "attachments"],
  tasks: ["tasks"],
  event: ["event_details", "day_moments"],
} as const satisfies Record<HistoryAbout, readonly string[]>;

export const historyFilterSchema = z.object({
  /** Words of a name, in any order. */
  q: z.string().trim().max(100).optional(),
  actor: z.string().max(100).optional(),
  about: z.enum(ABOUTS).optional(),
  guest: z.coerce.number().int().positive().optional(),
});

export type HistoryFilter = z.infer<typeof historyFilterSchema>;
