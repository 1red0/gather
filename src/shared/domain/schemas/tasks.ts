import { z } from "zod";

import { optionalDate, optionalNotes, requiredText, updateShape } from "./fields";

// ---------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------

const taskShape = {
  title: requiredText,
  due_date: optionalDate,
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
