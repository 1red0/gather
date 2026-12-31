/** What the lists of the API hold, as the screens read them. The shapes are the API's own (src/server/openapi/answers). */
import type { z } from "zod";

import type * as expenses from "@/server/openapi/answers/expenses";
import type { guest } from "@/server/openapi/answers/guests";
import type { table } from "@/server/openapi/answers/seating";

export type Guest = z.infer<typeof guest>;
export type SeatingTable = z.infer<typeof table>;
export type Venue = z.infer<typeof expenses.venue>;
export type Attire = z.infer<typeof expenses.attire>;
export type Decoration = z.infer<typeof expenses.decoration>;
export type Entertainment = z.infer<typeof expenses.entertainment>;
export type PhotoVideo = z.infer<typeof expenses.photoVideo>;
export type OtherExpense = z.infer<typeof expenses.otherExpense>;
export type Task = z.infer<typeof expenses.task>;
export type DayMoment = z.infer<typeof expenses.dayMoment>;

/** The records of each list, by its place in the API's addresses. */
export interface RecordsByKey {
  guests: Guest;
  tables: SeatingTable;
  venues: Venue;
  attires: Attire;
  decorations: Decoration;
  entertainments: Entertainment;
  "photo-videos": PhotoVideo;
  "other-expenses": OtherExpense;
  tasks: Task;
  "day-moments": DayMoment;
}

/** Something to pay for: it has a currency and payments. */
export type PaidRecord = Venue | Attire | Decoration | Entertainment | PhotoVideo | OtherExpense;

/** A guest as the lists show them: with their table's number, and who they come with in words. */
export type ShownGuest = Guest & { table_number?: number | null; partner_label?: string | null };

/** What the screens work out for something to pay for, in RON (src/features/expenses/model/item-money.ts). */
export type PaidInRon = Partial<{
  /** The part of the price that is covered. */
  amount_paid: number | null;
  /** The money that was handed over. */
  paid_shown: number;
  /** Turns what is left into the same at the rate chosen for it. */
  rest_scale: number;
  /** Turns its price and what covers it back into its own currency. */
  own_scale: number;
}>;

/** Something to pay for, as the budget reads it. */
export type Priced<R extends PaidRecord> = R & PaidInRon;

/** A venue on the budget: only one of each type counts, the others are options (src/features/expenses/model/venue-choice.ts). */
export type VenueChoice = Priced<Venue> & { is_option?: boolean };

/** Everything the planner holds, list by list. */
export interface PlannerData {
  guests: Guest[];
  tables: SeatingTable[];
  venues: VenueChoice[];
  attires: Array<Priced<Attire>>;
  decorations: Array<Priced<Decoration>>;
  entertainments: Array<Priced<Entertainment>>;
  "photo-videos": Array<Priced<PhotoVideo>>;
  "other-expenses": Array<Priced<OtherExpense>>;
  tasks: Task[];
}
