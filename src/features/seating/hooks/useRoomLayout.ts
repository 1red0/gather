"use client";

import { useMemo } from "react";

import type { SeatingTable } from "@/shared/domain/records";

import { layoutTables, type Spot } from "../model/room/arrange";
import type { Moving } from "../model/room/items";
import { featuresOutside, findClashes } from "../model/room/overlaps";
import { roomFor } from "../model/room/room-size";
import type { PlanFeature, Point, Room, RoomPlanData } from "../model/room/types";

export interface RoomLayout {
  room: Room;
  /** Where each table stands when nothing is being moved. */
  spots: Map<number, Spot>;
  /** Where each table is right now. */
  positions: Map<number, Point>;
  features: PlanFeature[];
  /** Tables that overlap something or stick out, and room items that stick out. */
  clashes: Set<number>;
  outside: Set<number>;
}

/** Where everything in the room is, what is being moved included. */
export function useRoomLayout(data: RoomPlanData, tables: SeatingTable[], moving: Moving | null): RoomLayout {
  const room = useMemo(() => roomFor(data, tables), [data, tables]);
  const spots = useMemo(() => layoutTables(tables, room, data.features), [tables, room, data]);
  const features = useMemo(
    () =>
      moving?.type === "feature"
        ? data.features.map((feature) => (feature.id === moving.id ? { ...feature, ...moving.at } : feature))
        : data.features,
    [data, moving],
  );
  const positions = useMemo(
    () => new Map<number, Point>(moving?.type === "table" ? [...spots, [moving.id, moving.at]] : spots),
    [spots, moving],
  );
  const clashes = useMemo(() => findClashes(tables, positions, room, features), [tables, positions, room, features]);
  const outside = useMemo(() => featuresOutside(features, room), [features, room]);
  return { room, spots, positions, features, clashes, outside };
}
