import type { Kysely } from "kysely";
import { z } from "zod";

import type { RowRef } from "@/server/audit/snapshots";
import type { Database } from "@/server/db";
import {
  ATTIRE_TYPES,
  DECORATION_TYPES,
  ENTERTAINMENT_TYPES,
  type PaidTable,
  PHOTO_VIDEO_TYPES,
} from "@/shared/domain/enums";
import {
  attireCreateSchema,
  attireUpdateSchema,
  decorationCreateSchema,
  decorationUpdateSchema,
  entertainmentCreateSchema,
  entertainmentUpdateSchema,
  lacksExpenseDetails,
  otherExpenseCreateSchema,
  otherExpenseUpdateSchema,
  photoVideoCreateSchema,
  photoVideoUpdateSchema,
} from "@/shared/domain/schemas/expenses";
import { dayMomentCreateSchema, dayMomentUpdateSchema } from "@/shared/domain/schemas/day-moments";
import { taskCreateSchema, taskUpdateSchema } from "@/shared/domain/schemas/tasks";
import { venueCreateSchema, venueUpdateSchema } from "@/shared/domain/schemas/venues";
import { type RefusalCode, said } from "@/shared/domain/refusals";
import { HttpError, refuse } from "@/shared/errors";

export type SimpleTable =
  "venues" | "attires" | "decorations" | "entertainments" | "photo_videos" | "other_expenses" | "tasks" | "day_moments";

/**
 * A resource with plain create/read/update/delete behavior and no
 * cross-record rules. Guests and tables have their own services.
 */
export interface SimpleResource {
  table: SimpleTable;
  /** Used in "… not found" messages. */
  missing: RefusalCode;
  createSchema: z.ZodType<Record<string, unknown>>;
  updateSchema: z.ZodType<Record<string, unknown>>;
  /** Optional `/by-type/{value}` filter. */
  filter?: { column: string; values: readonly string[]; label: string };
  /** Shapes a stored row for the API (e.g. 0/1 into booleans). */
  toApi?: (row: Record<string, unknown>) => Record<string, unknown>;
  /** A short name for one record, used in the change history. */
  describe: (row: Record<string, unknown>) => string;
  /** What else changes when a record is deleted, so that undoing it puts that back too. */
  changedByDeleting?: (db: Kysely<Database>, id: number) => Promise<RowRef[]>;
  /** Rejects an update (by throwing an HttpError) that would break this record or another. */
  checkUpdate?: (
    db: Kysely<Database>,
    existing: Record<string, unknown>,
    changes: Record<string, unknown>,
  ) => Promise<void> | void;
}

const storedFees = z.array(z.object({ name: z.string().catch(""), amount: z.coerce.number().catch(0) })).catch([]);

/** A venue's fees as the API returns them: always a list. */
function parseFees(value: unknown): Array<{ name: string; amount: number }> {
  if (typeof value !== "string" || !value) return [];
  try {
    return storedFees.parse(JSON.parse(value));
  } catch {
    return [];
  }
}

const text = (value: unknown, fallback: string) => (typeof value === "string" && value !== "" ? value : fallback);
const humanType = (value: unknown) => text(value, "").replaceAll("_", " ");

/** The event, when one of its places is this venue. */
async function eventAt(db: Kysely<Database>, id: number): Promise<RowRef[]> {
  const events = await db
    .selectFrom("event_details")
    .select("id")
    .where((eb) => eb.or([eb("venue_id", "=", id), eb("church_venue_id", "=", id), eb("city_hall_venue_id", "=", id)]))
    .execute();
  return events.map((event) => ({ table: "event_details", id: event.id }));
}

export const venuesResource: SimpleResource = {
  table: "venues",
  missing: "venueNotFound",
  createSchema: venueCreateSchema,
  updateSchema: venueUpdateSchema,
  toApi: (row) => ({ ...row, fees: parseFees(row.fees) }),
  describe: (row) => `venue "${text(row.name, "unnamed")}"`,
  changedByDeleting: eventAt,
  // The event's restaurant, church and City Hall must keep their type.
  checkUpdate: async (db, existing, changes) => {
    if (changes.venue_type === undefined || changes.venue_type === existing.venue_type) return;
    if ((await eventAt(db, Number(existing.id))).length > 0) throw refuse(409, "venueInUse");
  },
};

export const attiresResource: SimpleResource = {
  table: "attires",
  missing: "attireNotFound",
  createSchema: attireCreateSchema,
  updateSchema: attireUpdateSchema,
  filter: { column: "attire_type", values: ATTIRE_TYPES, label: "attire_type" },
  describe: (row) =>
    `attire "${text(row.description, `${humanType(row.attire_category ?? "other")} (${humanType(row.attire_type)})`)}"`,
};

export const decorationsResource: SimpleResource = {
  table: "decorations",
  missing: "decorationNotFound",
  createSchema: decorationCreateSchema,
  updateSchema: decorationUpdateSchema,
  filter: { column: "decoration_type", values: DECORATION_TYPES, label: "decoration_type" },
  describe: (row) => `decor "${text(row.name, humanType(row.decoration_type ?? "other"))}"`,
};

export const entertainmentsResource: SimpleResource = {
  table: "entertainments",
  missing: "entertainmentNotFound",
  createSchema: entertainmentCreateSchema,
  updateSchema: entertainmentUpdateSchema,
  filter: { column: "type", values: ENTERTAINMENT_TYPES, label: "entertainment_type" },
  describe: (row) => `entertainment "${text(row.description, humanType(row.type))}"`,
};

export const photoVideosResource: SimpleResource = {
  table: "photo_videos",
  missing: "photoVideoNotFound",
  createSchema: photoVideoCreateSchema,
  updateSchema: photoVideoUpdateSchema,
  filter: { column: "type", values: PHOTO_VIDEO_TYPES, label: "photo_video_type" },
  describe: (row) => `photo/video "${text(row.description, humanType(row.type))}"`,
};

export const otherExpensesResource: SimpleResource = {
  table: "other_expenses",
  missing: "expenseNotFound",
  createSchema: otherExpenseCreateSchema,
  updateSchema: otherExpenseUpdateSchema,
  describe: (row) => `other expense "${text(row.name, humanType(row.category ?? "other"))}"`,
  // One saved before details were asked for can still be paid or priced without them.
  checkUpdate: (_db, existing, changes) => {
    if (changes.name === undefined && changes.category === undefined) return;
    if (lacksExpenseDetails({ ...existing, ...changes }))
      throw new HttpError(422, `name: ${said("detailsNeeded")}`, [{ code: "detailsNeeded", field: "name" }]);
  },
};

/** The resource of each table whose rows cost money. */
export const PAID_RESOURCES: Record<PaidTable, Pick<SimpleResource, "missing" | "describe">> = {
  venues: venuesResource,
  attires: attiresResource,
  decorations: decorationsResource,
  entertainments: entertainmentsResource,
  photo_videos: photoVideosResource,
  other_expenses: otherExpensesResource,
};

export const tasksResource: SimpleResource = {
  table: "tasks",
  missing: "taskNotFound",
  createSchema: taskCreateSchema,
  updateSchema: taskUpdateSchema,
  toApi: (row) => ({ ...row, done: Boolean(row.done) }),
  describe: (row) => `task "${text(row.title, "untitled")}"`,
};

export const dayMomentsResource: SimpleResource = {
  table: "day_moments",
  missing: "momentNotFound",
  createSchema: dayMomentCreateSchema,
  updateSchema: dayMomentUpdateSchema,
  describe: (row) => `moment "${text(row.title, "untitled")}"`,
};
