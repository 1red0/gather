import { z } from "zod";

import type { Contact } from "../../contact";
import type { HistoryEntry } from "../../audit/history";
import { REFUSALS, type RefusalCode } from "../../../shared/domain/refusals";
import { changeId, count, id, millis, text } from "./fields";

export const ok = z.strictObject({ ok: z.literal(true) });
/** After deleting something that can have files: how many went with it, left out when it had none. */
export const deleted = z.strictObject({ ok: z.literal(true), files: z.int().positive().optional() });

export const okWithChange = z.strictObject({ ok: z.literal(true), change_id: changeId });

const refusal = z.strictObject({
  code: z.enum(Object.keys(REFUSALS) as RefusalCode[]).describe("Why, as a code that stays the same."),
  values: z
    .record(z.string(), z.union([z.string(), z.number()]))
    .optional()
    .describe("What the reason is about, such as a limit."),
  field: z.string().optional().describe("The field of the request it is about."),
});

export const errorAnswer = z.strictObject({
  detail: z.string().describe("What went wrong, in English."),
  refusals: z.array(refusal).optional().describe("The same as codes, when the app has one for it."),
});

export const health = z.strictObject({ ok: z.literal(true), database: z.enum(["sqlite", "postgres"]) });

export const csvFile = z.string();

export const calendarFile = z.string();
export const calendarLink = z.strictObject({ made: z.boolean() });
export const newCalendarLink = z.strictObject({
  token: z.string().describe("The last part of the link. It can't be read again."),
});

export const apiDefinition = z.record(z.string(), z.unknown()).describe("An OpenAPI 3.1 document.");

export const contact = z.strictObject({ name: text, email: text }) satisfies z.ZodType<Contact>;

// ---------------------------------------------------------------------------
// History
// ---------------------------------------------------------------------------

const snapshots = z.array(
  z.strictObject({
    table: z.string(),
    id,
    row: z.record(z.string(), z.unknown()).nullable().describe("The stored row; null when it didn't exist."),
  }),
);

export const historyPeople = z.array(z.string().describe("A username, RSVP link or Master account."));

export const historyEntry = z.strictObject({
  id,
  at: millis,
  actor: z.string().describe("The username of whoever made the change, or RSVP link."),
  action: z.string(),
  entity: z.string(),
  entity_id: count,
  summary: z.string(),
  before: snapshots,
  after: snapshots,
  undone_at: millis.nullable(),
}) satisfies z.ZodType<Omit<HistoryEntry, "before" | "after">>;

export const undoneEntry = historyEntry.extend({
  redo_id: changeId.describe("The history entry of this undo; undo it to bring the change back."),
});
