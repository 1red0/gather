"use client";

import { useMemo } from "react";

import type { SeatingTable } from "@/shared/domain/records";

import { layoutTables, type Spot } from "../model/room/arrange";
import { allMoving } from "../model/room/beside";
import type { Moving } from "../model/room/items";
import { findProblems, narrowestAisle, type Aisle, type Problems } from "../model/room/overlaps";
import { roomFor } from "../model/room/room-size";
import type { PlanFeature, Point, Room, RoomPlanData } from "../model/room/types";

export interface RoomLayout {
  room: Room;
  /** Where each table stands when nothing is being moved. */
  spots: Map<number, Spot>;
  /** Where each table is right now. */
  positions: Map<number, Point>;
  features: PlanFeature[];
  /** What is wrong right now, while something moves too. */
  problems: Problems;
  /** With everything where it was last put down: the plan's edges and the texts around it hold still during a move. */
  resting: { features: PlanFeature[]; problems: Problems; aisle: Aisle | null };
}

/** Where everything in the room is, what is being moved included. */
export function useRoomLayout(data: RoomPlanData, tables: SeatingTable[], moving: Moving | null): RoomLayout {
  const room = useMemo(() => roomFor(data, tables), [data, tables]);
  const spots = useMemo(() => layoutTables(tables, room, data.features), [tables, room, data]);
  const resting = useMemo(() => {
    const plan = { tables, positions: spots, features: data.features };
    return { features: data.features, problems: findProblems(plan, room), aisle: narrowestAisle(plan) };
  }, [tables, spots, data, room]);
  const features = useMemo(
    () =>
      moving?.type === "feature"
        ? data.features.map((feature) => (feature.id === moving.id ? { ...feature, ...moving.at } : feature))
        : data.features,
    [data, moving],
  );
  const positions = useMemo(
    () =>
      new Map<number, Point>([
        ...spots,
        ...(moving ? allMoving(moving) : [])
          .filter(({ item }) => item.type === "table")
          .map(({ item, at }) => [item.id, at] as const),
      ]),
    [spots, moving],
  );
  const problems = useMemo(
    () => (moving ? findProblems({ tables, positions, features }, room) : resting.problems),
    [moving, tables, positions, features, room, resting],
  );
  return { room, spots, positions, features, problems, resting };
}
