import { z } from "zod";

import { DEFAULT_TABLE_CAPACITY, MAX_TABLE_NUMBER, MAX_TABLE_SEATS, MIN_TABLE_SEATS, TABLE_TYPES } from "../enums";
import { optionalNotes, optionalText } from "./fields";

// ---------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------

const tableSeats = z
  .number()
  .int()
  .min(MIN_TABLE_SEATS, `A table has ${MIN_TABLE_SEATS} to ${MAX_TABLE_SEATS} seats`)
  .max(MAX_TABLE_SEATS, `A table has ${MIN_TABLE_SEATS} to ${MAX_TABLE_SEATS} seats`);

const tableNumber = z
  .number()
  .int()
  .min(1, `A table number is from 1 to ${MAX_TABLE_NUMBER}`)
  .max(MAX_TABLE_NUMBER, `A table number is from 1 to ${MAX_TABLE_NUMBER}`);

export const tableCreateSchema = z
  .strictObject({
    /** Empty: the wedding party table gets 1, any other the lowest free number. */
    table_number: tableNumber.nullish(),
    name: optionalText,
    table_type: z.enum(TABLE_TYPES).default("guests"),
    capacity: tableSeats.optional(),
    notes: optionalNotes,
  })
  .transform((table) => ({ ...table, capacity: table.capacity ?? DEFAULT_TABLE_CAPACITY[table.table_type] }));

export const tableUpdateSchema = z.strictObject({
  table_number: tableNumber.nullish(),
  name: z.string().trim().nullish(),
  table_type: z.enum(TABLE_TYPES).nullish(),
  capacity: tableSeats.nullish(),
  notes: optionalNotes.optional(),
});

export type TableCreate = z.infer<typeof tableCreateSchema>;

export type TableUpdate = z.infer<typeof tableUpdateSchema>;
