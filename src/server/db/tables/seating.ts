import type { ColumnType, Generated, Selectable } from "kysely";

import type { RoomFeatureKind, TableShape, TableType } from "@/shared/domain/enums";

export interface TablesTable {
  id: Generated<number>;
  /** The number shown on the table ("Table 3"): 1 is the wedding party table's, the rest are unique and chosen freely. */
  table_number: number;
  name: string | null;
  table_type: TableType;
  capacity: number;
  /** Private notes for the couple; never shown on RSVP links. */
  notes: ColumnType<string | null, string | null | undefined, string | null>;
  /** Where the table's centre stands on the room plan, in metres; null until placed. */
  plan_x: ColumnType<number | null, number | null | undefined, number | null>;
  plan_y: ColumnType<number | null, number | null | undefined, number | null>;
  /** Degrees clockwise; null is 0. */
  plan_rotation: ColumnType<number | null, number | null | undefined, number | null>;
  /** Round or long; null takes the default for the table type. */
  plan_shape: ColumnType<TableShape | null, TableShape | null | undefined, TableShape | null>;
  /** Stays where it is when the others are arranged. Written as 0/1, like every DbBoolean. */
  plan_locked: ColumnType<boolean | number, 0 | 1 | undefined, 0 | 1>;
}

/** The room the tables stand in (a single row per wedding), in metres. */
export interface RoomPlanTable {
  id: Generated<number>;
  width: number;
  length: number;
}

/** Something else in the room: dance floor, stage, bar… Position is its centre, in metres. */
export interface RoomFeaturesTable {
  id: Generated<number>;
  kind: RoomFeatureKind;
  label: string | null;
  x: number;
  y: number;
  width: number;
  length: number;
  rotation: ColumnType<number, number | undefined, number>;
}

export type TableRow = Selectable<TablesTable>;

export type RoomFeatureRow = Selectable<RoomFeaturesTable>;
