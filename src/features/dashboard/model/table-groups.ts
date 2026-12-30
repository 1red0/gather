import { seatsTaken, tableNumber } from "@/features/seating/model/seating";
import type { Guest, SeatingTable } from "@/shared/domain/records";

/** With more tables than this, the full and the empty ones are only a line of numbers. */
const DRAWN_AT_ONCE = 6;

export interface TableGroups {
  /** The tables to draw, each with how many sit there. */
  drawn: Array<{ table: SeatingTable; seated: number }>;
  /** The numbers of the others. */
  full: number[];
  empty: number[];
}

/** A few tables are all drawn; of many, only those partly taken, as a wall of the same drawing says nothing. */
export function tableGroups(tables: SeatingTable[], guests: Guest[]): TableGroups {
  const all = tables.map((table) => ({ table, seated: seatsTaken(guests, table.id) }));
  if (all.length <= DRAWN_AT_ONCE) return { drawn: all, full: [], empty: [] };
  const groups: TableGroups = { drawn: [], full: [], empty: [] };
  for (const one of all) {
    if (one.seated >= (one.table.capacity || 0)) groups.full.push(tableNumber(one.table));
    else if (one.seated === 0) groups.empty.push(tableNumber(one.table));
    else groups.drawn.push(one);
  }
  return groups;
}
