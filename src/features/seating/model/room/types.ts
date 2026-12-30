/** The room plan's data. Everything is in metres; a position is the centre of a table or item, measured from the
room's top-left corner, and a rotation is in degrees clockwise. */

export type TableShape = "round" | "long";

export interface PlanTable {
  id: number;
  table_number?: number;
  name?: string | null;
  table_type: string;
  capacity: number;
  plan_x?: number | null;
  plan_y?: number | null;
  plan_rotation?: number | null;
  plan_shape?: TableShape | null;
  /** Whether it stays where it is when the others are arranged. */
  plan_locked?: boolean | number;
}

export interface PlanFeature {
  id: number;
  kind: string;
  label: string | null;
  x: number;
  y: number;
  width: number;
  length: number;
  rotation: number;
}

export interface Room {
  width: number;
  length: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** The room plan as the API returns it. */
export interface RoomPlanData extends Room {
  /** False until the couple saves a size. */
  saved: boolean;
  features: PlanFeature[];
}
