import type { SeatingTable } from "@/shared/domain/records";

import type { Spot } from "../room/arrange";
import { isLocked, type TableChange } from "../room/items";
import { narrowestAisle } from "../room/overlaps";
import type { PlanFeature, PlanTable, Point, Room } from "../room/types";
import { arrange, type Task } from "./arrange";
import { helpFor, type Help } from "./help";
import { PATTERNS, type Pattern } from "./patterns";

/** Which tables are arranged: those nobody placed yet, the ones picked, or all but the locked ones. */
export const SCOPES = ["loose", "picked", "unlocked"] as const;
export type Scope = (typeof SCOPES)[number];

/** The plan as it is. */
export interface Plan {
  tables: SeatingTable[];
  spots: Map<number, Spot>;
  room: Room;
  features: PlanFeature[];
  /** Tables nobody sits at yet. */
  empty: ReadonlySet<number>;
}

/** The tables that would be arranged. A locked one never is. */
export function tablesIn(scope: Scope, { tables, spots }: Plan, picked: ReadonlySet<number>): SeatingTable[] {
  const isLoose = ({ id }: SeatingTable) => !spots.get(id)?.placed;
  const isWanted = { loose: isLoose, picked: ({ id }: SeatingTable) => picked.has(id), unlocked: () => true }[scope];
  return tables.filter((table) => !isLocked(table) && isWanted(table));
}

/** One way to lay the tables out, to look at before anything moves. */
export interface Layout {
  pattern: Pattern;
  /** The tables as they would be turned, and where each would stand. */
  tables: SeatingTable[];
  positions: Map<number, Point>;
  /** The tables that would move. */
  moving: ReadonlySet<number>;
  /** What to save: the places, and the tables that leave the plan because they have none. */
  changes: TableChange[];
  off: number[];
  /** Tables without a place, and what would give them one. */
  missing: SeatingTable[];
  help: Help | null;
  /** The narrowest way between two tables, in metres; null when none is narrow. */
  aisle: number | null;
}

/** Tables that aren't arranged stay where the plan shows them, unless they wait beside it. */
const staying = ({ tables, spots }: Plan, arranged: ReadonlySet<number>) =>
  tables.flatMap((table) => {
    const at = spots.get(table.id);
    return at && !at.isWaiting && !arranged.has(table.id) ? [{ table, at }] : [];
  });

function layoutOf(plan: Plan, task: Task, pattern: Pattern): Layout {
  const { placements, missing } = arrange(task, pattern);
  const byId = new Map(placements.map((one) => [one.id, one]));
  const noPlace = new Set(missing.map(({ id }) => id));
  const changes = placements.filter(({ id, x, y, rotation }) => {
    const now = plan.spots.get(id);
    const table = plan.tables.find((one) => one.id === id);
    return !now?.placed || now.x !== x || now.y !== y || (table?.plan_rotation ?? 0) !== rotation;
  });
  const tables = plan.tables.map((table) => ({
    ...table,
    plan_rotation: byId.get(table.id)?.rotation ?? table.plan_rotation,
  }));
  const positions = new Map<number, Point>([
    ...task.fixed.map(({ table, at }) => [table.id, at] as const),
    ...placements.map(({ id, x, y }) => [id, { x, y }] as const),
  ]);
  return {
    pattern,
    tables,
    positions,
    moving: new Set(changes.map(({ id }) => id)),
    changes,
    off: [...noPlace],
    missing: plan.tables.filter(({ id }) => noPlace.has(id)),
    help: missing.length ? helpFor(task, pattern) : null,
    aisle: narrowestAisle({ tables, positions, features: plan.features })?.space ?? null,
  };
}

/** Every pattern with these tables, and what stays where it is. */
export function layoutsFor(plan: Plan, arranged: SeatingTable[]): { fixed: PlanTable[]; layouts: Layout[] } {
  const fixed = staying(plan, new Set(arranged.map(({ id }) => id)));
  const task: Task = {
    tables: arranged,
    room: plan.room,
    features: plan.features,
    fixed,
    empty: plan.empty,
    mayTurn: true,
  };
  return { fixed: fixed.map(({ table }) => table), layouts: PATTERNS.map((one) => layoutOf(plan, task, one)) };
}
