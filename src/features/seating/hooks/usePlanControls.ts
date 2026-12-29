"use client";

import type { KeyboardEvent, MouseEvent, PointerEvent, RefObject } from "react";

import { halfExtentOf, type Item, type Moving } from "../model/room/items";
import type { PlanFeature, PlanTable, Point } from "../model/room/types";
import { useArrowMoves } from "./useArrowMoves";
import { useItemDrag, type ItemMoves } from "./useItemDrag";
import type { useSelectedItem } from "./useSelectedItem";

/** Selecting and moving what is on the plan, by mouse, finger or keyboard. */
export function usePlanControls(
  svg: RefObject<SVGSVGElement | null>,
  canEdit: boolean,
  { selected, toggle, clear }: ReturnType<typeof useSelectedItem>,
  plan: Omit<ItemMoves, "halfOf"> & { tables: PlanTable[]; features: PlanFeature[]; moving: Moving | null },
) {
  const moves: ItemMoves = { ...plan, halfOf: (item) => halfExtentOf(item, plan.tables, plan.features) };
  const drag = useItemDrag(svg, canEdit, moves, { onTap: (item) => toggle(item), onTapFloor: clear });
  const arrows = useArrowMoves(moves);

  return {
    /** For the plan itself. */
    handlers: drag.handlers,
    /** For each thing on it. */
    controls: {
      selected,
      moving: plan.moving,
      onPress(event: PointerEvent, item: Item, at: Point) {
        if (!canEdit || event.button !== 0) return;
        arrows.save();
        drag.start(event, item, at);
      },
      /** Viewers select with a click; so do screen readers, whose clicks come without a pointer. */
      onClick(event: MouseEvent, item: Item) {
        if (canEdit && event.detail !== 0) return;
        event.stopPropagation();
        toggle(item);
      },
      onKey(event: KeyboardEvent, item: Item, at: Point) {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          toggle(item, true);
        } else if (event.key === "Escape") clear();
        else if (canEdit) arrows.onKey(event, item, at);
      },
    },
  };
}
