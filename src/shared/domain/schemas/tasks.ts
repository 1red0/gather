import { z } from "zod";

import { optionalDate, optionalName, optionalNotes, optionalTime, requiredText, updateShape } from "./fields";

// ---------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------

const taskShape = {
  title: requiredText,
  due_date: optionalDate,
  due_time: optionalTime,
  assignee: optionalName,
  done: z.boolean().transform((value) => (value ? 1 : 0)),
  notes: optionalNotes,
};

export const taskCreateSchema = z.strictObject({
  ...taskShape,
  done: z
    .boolean()
    .default(false)
    .transform((value) => (value ? 1 : 0)),
});

export const taskUpdateSchema = z.strictObject(updateShape(taskShape));

/** More than anyone picks from a list at once. */
const MOST_AT_ONCE = 100;

export const tasksCreateSchema = z.strictObject({ tasks: z.array(taskCreateSchema).min(1).max(MOST_AT_ONCE) });

export type NewTask = z.infer<typeof taskCreateSchema>;
