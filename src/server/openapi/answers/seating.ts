import { z } from "zod";

import type { RoomPlan } from "../../../features/seating/server/room";
import type { TableSummary } from "../../../features/seating/server/table-summary";
import { ROOM_FEATURE_KINDS, TABLE_SHAPES, TABLE_TYPES } from "../../../shared/domain/enums";
import type { RoomFeatureRow, TableRow } from "../../db/tables/seating";
import { changeId, id, number, text } from "./fields";

export const table = z.strictObject({
  id,
  table_number: z.int(),
  name: text,
  table_type: z.enum(TABLE_TYPES),
  capacity: z.int(),
  notes: text,
  plan_x: number.describe("The table's centre on the room plan, in metres; null until it is placed."),
  plan_y: number,
  plan_rotation: number.describe("Degrees clockwise."),
  plan_shape: z.enum(TABLE_SHAPES).nullable(),
  plan_locked: z.boolean().describe("Whether it stays where it is when the others are arranged."),
  occupied: z.int().describe("Seats taken, children included."),
  available_seats: z.int(),
}) satisfies z.ZodType<TableSummary & TableRow>;

export const addedTables = z.strictObject({
  added: z.int().describe("How many tables were added."),
  change_id: changeId,
});

export const copiedTable = z.strictObject({ table, change_id: changeId });

export const tableAvailable = z.boolean().describe("Whether it has a free seat.");

export const tableOccupancy = z.int().describe("Seats taken, children included.");

export const roomFeature = z.strictObject({
  id,
  kind: z.enum(ROOM_FEATURE_KINDS),
  label: text,
  x: z.number(),
  y: z.number(),
  width: z.number(),
  length: z.number(),
  rotation: z.number(),
}) satisfies z.ZodType<RoomFeatureRow>;

const roomPlanShape = {
  width: z.number().describe("In metres, like every length here."),
  length: z.number(),
  saved: z.boolean().describe("False while this is the size a plan starts with."),
  features: z.array(roomFeature),
};

export const roomPlan = z.strictObject(roomPlanShape) satisfies z.ZodType<RoomPlan>;

export const savedRoomPlan = z.strictObject({ ...roomPlanShape, change_id: changeId });

const savedSize = z
  .strictObject({ width: roomPlanShape.width, length: roomPlanShape.length })
  .nullable()
  .describe("The room's saved size; null without one.");

export const placedTables = z.strictObject({
  tables: z.array(table).describe("Every table named in the request that still exists, where it stands now."),
  room: savedSize,
  change_id: changeId,
});

export const savedRoomFeature = z.strictObject({ feature: roomFeature, change_id: changeId });

export const addedRoomFeature = z.strictObject({ feature: roomFeature, room: savedSize, change_id: changeId });
