"use client";

import type { RefObject } from "react";

import type { SeatingTable } from "@/shared/domain/records";

import type { Moving } from "../model/room/items";
import { planBounds } from "../model/room/room-size";
import type { RoomPlanData } from "../model/room/types";
import { openingZoom, planView } from "../model/room/view";
import { usePlanSpace } from "./usePlanSpace";
import { usePlanZoom } from "./usePlanZoom";
import { useRoomLayout } from "./useRoomLayout";

/** Where everything in the room is, and how it is drawn in the space the screen has. */
export function usePlanLook(
  svg: RefObject<SVGSVGElement | null>,
  canvas: RefObject<HTMLElement | null>,
  {
    tables,
    data,
    moving,
    isFull,
  }: { tables: SeatingTable[]; data: RoomPlanData; moving: Moving | null; isFull: boolean },
) {
  const space = usePlanSpace(canvas, isFull);
  const layout = useRoomLayout(data, tables, moving);
  const { room, spots, resting } = layout;
  // The edges stay where they are while something moves.
  const bounds = planBounds(tables, spots, resting.features, room);
  const [first] = tables;
  const zooming = usePlanZoom(svg, canvas, {
    zoom: openingZoom(bounds, room, space, tables.length > 0),
    spot: first && spots.get(first.id),
  });
  return { space, layout, zooming, view: planView(bounds, room, zooming.zoom, space) };
}
