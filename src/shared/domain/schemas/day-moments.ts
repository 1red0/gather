import { z } from "zod";

import { optionalName, optionalNotes, requiredText, requiredTime, updateShape } from "./fields";

/** What happens on the wedding day besides the ceremonies and the party. */
const momentShape = {
  time: requiredTime,
  title: requiredText,
  place: optionalName,
  assignee: optionalName,
  details: optionalNotes,
};

export const dayMomentCreateSchema = z.strictObject(momentShape);
export const dayMomentUpdateSchema = z.strictObject(updateShape(momentShape));
