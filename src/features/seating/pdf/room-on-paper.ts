/** What the pages about the room draw and list: the room, and everything in it where it stands. */
import type { Guest, SeatingTable } from "@/shared/domain/records";
import { compareTables } from "@/shared/domain/enums";

import { layoutTables } from "../model/room/arrange";
import { itemKey } from "../model/room/items";
import { findProblems } from "../model/room/overlaps";
import { planBounds, roomFor } from "../model/room/room-size";
import type { Box, PlanFeature, Room, RoomPlanData } from "../model/room/types";
import { seatsFor } from "../model/seating";
import type { PlacedTable } from "./room-tables";

export interface RoomOnPaper {
  room: Room;
  /** The room and whatever stands out of it, so that nothing is off the page. */
  bounds: Box;
  features: Array<{ feature: PlanFeature; isOutside: boolean }>;
  /** In the order of every list. */
  tables: PlacedTable[];
}

/** As on the table cards: guests who declined are left out. */
const takenAt = (table: SeatingTable, guests: Guest[]) =>
  seatsFor(guests.filter((guest) => guest.table_id === table.id && guest.rsvp_status !== "no"));

export function roomOnPaper(tables: SeatingTable[], guests: Guest[], data: RoomPlanData): RoomOnPaper {
  const { features } = data;
  const room = roomFor(data, tables);
  const positions = layoutTables(tables, room, features);
  const { outside } = findProblems({ tables, positions, features }, room);
  const keys = new Set(outside.map(itemKey));
  return {
    room,
    bounds: planBounds(tables, positions, features, room),
    features: features.map((feature) => ({
      feature,
      isOutside: keys.has(itemKey({ type: "feature", id: feature.id })),
    })),
    tables: [...tables].sort(compareTables).flatMap((table) => {
      const at = positions.get(table.id);
      const isOutside = keys.has(itemKey({ type: "table", id: table.id }));
      return at ? [{ table, at, taken: takenAt(table, guests), isOutside }] : [];
    }),
  };
}
