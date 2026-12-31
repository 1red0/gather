import { z } from "zod";

import { REFUSALS } from "../refusals";
import { ROOM_FEATURE_KINDS, TABLE_SHAPES } from "../enums";

// ---------------------------------------------------------------------------
// Room plan (all lengths in metres)
// ---------------------------------------------------------------------------

/** The largest room the plan accepts, in metres. */
export const MAX_ROOM_SIZE = 200;

const roomSize = z.number().min(3).max(MAX_ROOM_SIZE);

export const planCoordinate = z.number().min(0).max(MAX_ROOM_SIZE);

// 0.1 m: a thin wall.
const featureSize = z.number().min(0.1).max(MAX_ROOM_SIZE);

/** Any whole angle; stored as 0-359. */
const rotation = z
  .number()
  .int()
  .min(-3600)
  .max(3600)
  .transform((value) => ((value % 360) + 360) % 360);

export const roomSizeSchema = z.strictObject({ width: roomSize, length: roomSize });

/** Puts tables on the plan: each one's centre, and optionally its turn, its shape and whether it is locked there. */
export const tablePlacementSchema = z.strictObject({
  tables: z
    .array(
      z.strictObject({
        id: z.number().int().positive(),
        x: planCoordinate,
        y: planCoordinate,
        rotation: rotation.optional(),
        shape: z.enum(TABLE_SHAPES).nullish(),
        locked: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(500)
    .refine((list) => new Set(list.map((item) => item.id)).size === list.length, REFUSALS.tableTwice),
  /** Tables nobody placed yet, and where the plan shows them. One that was placed meanwhile stays there. */
  unplaced: z
    .array(z.strictObject({ id: z.number().int().positive(), x: planCoordinate, y: planCoordinate }))
    .max(500)
    .optional(),
  /** Tables taken off the plan: they have no place in it, and wait beside it. */
  off: z.array(z.number().int().positive()).max(500).optional(),
  /**
   * The size the plan suggested, saved in the same change when none is saved yet. When one is, this comes from an
   * older screen: that size stays, and the tables under `unplaced` aren't placed.
   */
  room: roomSizeSchema.optional(),
});

export const roomFeatureCreateSchema = z.strictObject({
  kind: z.enum(ROOM_FEATURE_KINDS),
  label: z
    .string()
    .trim()
    .max(60)
    .nullish()
    .transform((value) => value || null),
  x: planCoordinate,
  y: planCoordinate,
  width: featureSize,
  length: featureSize,
  rotation: rotation.optional(),
  /** The size the plan suggested, saved in the same change when none is saved yet. */
  room: roomSizeSchema.optional(),
});

export const roomFeatureUpdateSchema = z.strictObject({
  kind: z.enum(ROOM_FEATURE_KINDS).optional(),
  label: z
    .string()
    .trim()
    .max(60)
    .nullish()
    .transform((value) => (value === undefined ? undefined : value || null)),
  x: planCoordinate.optional(),
  y: planCoordinate.optional(),
  width: featureSize.optional(),
  length: featureSize.optional(),
  rotation: rotation.optional(),
});

export type RoomSize = z.infer<typeof roomSizeSchema>;

export type TablePlacement = z.infer<typeof tablePlacementSchema>;

export type RoomFeatureCreate = z.infer<typeof roomFeatureCreateSchema>;

export type RoomFeatureUpdate = z.infer<typeof roomFeatureUpdateSchema>;
