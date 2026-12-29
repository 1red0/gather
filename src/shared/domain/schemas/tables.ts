import { z } from "zod";

import { said } from "../refusals";
import { DEFAULT_TABLE_CAPACITY, MAX_TABLE_NUMBER, MAX_TABLE_SEATS, MIN_TABLE_SEATS, TABLE_TYPES } from "../enums";
import { optionalNotes, optionalText } from "./fields";

// ---------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------

const tableSeats = z
  .number()
  .int()
  .min(MIN_TABLE_SEATS, said("seatsRange", { least: MIN_TABLE_SEATS, most: MAX_TABLE_SEATS }))
  .max(MAX_TABLE_SEATS, said("seatsRange", { least: MIN_TABLE_SEATS, most: MAX_TABLE_SEATS }));

const tableNumber = z
  .number()
  .int()
  .min(1, said("tableNumberRange", { most: MAX_TABLE_NUMBER }))
  .max(MAX_TABLE_NUMBER, said("tableNumberRange", { most: MAX_TABLE_NUMBER }));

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
