import { freeSeats } from "@/features/seating/model/seating";
import type { Guest, SeatingTable } from "@/shared/domain/records";

export interface CrowdedTable {
  table: SeatingTable;
  /** People there without a chair. */
  extra: number;
  /** Who answered last of those who sit there: most often why it is too full. */
  lastAnswer: string | null;
}

/** The tables with more people than chairs: an answer is always taken, also when it brings somebody nobody planned for. */
export function crowdedTables(tables: SeatingTable[], guests: Guest[]): CrowdedTable[] {
  return tables
    .filter((table) => freeSeats(guests, table) < 0)
    .map((table) => {
      const [last] = guests
        .filter(({ table_id, rsvp_status }) => table_id === table.id && rsvp_status === "yes")
        .filter(({ rsvp_responded_at }) => rsvp_responded_at !== null)
        .sort((a, b) => Number(b.rsvp_responded_at) - Number(a.rsvp_responded_at));
      return { table, extra: -freeSeats(guests, table), lastAnswer: last?.name ?? null };
    });
}
