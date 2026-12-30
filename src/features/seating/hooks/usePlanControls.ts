"use client";

import type { KeyboardEvent, MouseEvent, PointerEvent, RefObject } from "react";

import type { SeatingTable } from "@/shared/domain/records";

import { halfExtentOf, isLocked, isSame, type Item, type Moving } from "../model/room/items";
import type { PlanFeature, Point } from "../model/room/types";
import type { Stop } from "../model/room/walk";
import { tableNumber } from "../model/seating";
import { useArrowMoves } from "./useArrowMoves";
import { useItemDrag, type ItemMoves } from "./useItemDrag";
import { usePlanFocus } from "./usePlanFocus";
import type { useSelectedItem } from "./useSelectedItem";

interface Plan extends Omit<ItemMoves, "halfOf" | "isFixed"> {
  tables: SeatingTable[];
  features: PlanFeature[];
  positions: Map<number, Point>;
  moving: Moving | null;
  onRemove: (item: Item) => void;
}

const stopsOn = ({ tables, features, positions }: Plan): Stop[] => [
  ...tables.map((table) => ({
    type: "table" as const,
    id: table.id,
    at: positions.get(table.id) ?? { x: 0, y: 0 },
    number: tableNumber(table),
  })),
  ...features.map(({ id, x, y }) => ({ type: "feature" as const, id, at: { x, y } })),
];

/** What each key does to the thing it is pressed on; the arrows and digits are apart. */
function keysOf(
  { type, id, at }: Moving,
  canEdit: boolean,
  { toggle, clear }: ReturnType<typeof useSelectedItem>,
  {
    arrows,
    isFixed,
    onRemove,
  }: Pick<ItemMoves, "isFixed"> & {
    arrows: ReturnType<typeof useArrowMoves>;
    onRemove: (item: Item) => void;
  },
): Partial<Record<string, () => void>> {
  const item = { type, id };
  const isHeld = arrows.isHeld(item);
  const open = () => toggle(item, true);
  const remove = () => onRemove(item);
  return {
    Enter: isHeld ? arrows.save : open,
    " ": canEdit && !isFixed(item) ? () => (isHeld ? arrows.save() : arrows.pickUp(item, at)) : open,
    Escape: isHeld ? arrows.putBack : clear,
    ...(canEdit && type === "feature" && { Delete: remove, Backspace: remove }),
  };
}

/** Selecting and moving what is on the plan, by mouse, finger or keyboard. */
export function usePlanControls(
  svg: RefObject<SVGSVGElement | null>,
  canEdit: boolean,
  selection: ReturnType<typeof useSelectedItem>,
  plan: Plan,
) {
  const { selected, toggle, clear } = selection;
  const isFixed = ({ type, id }: Item) =>
    type === "table" && plan.tables.some((table) => table.id === id && isLocked(table));
  const moves: ItemMoves = {
    ...plan,
    isFixed,
    halfOf: (item) => halfExtentOf(item, plan.tables, plan.features),
  };
  const drag = useItemDrag(svg, moves, { onTap: (item) => toggle(item), onTapFloor: clear });
  const arrows = useArrowMoves(moves);
  const { stop, onFocus, walk } = usePlanFocus(svg, stopsOn(plan));

  const movesWithArrows = (item: Item) => canEdit && !isFixed(item) && (arrows.isHeld(item) || isSame(selected, item));

  return {
    /** For the plan itself. */
    handlers: drag.handlers,
    isMovingByKeys: arrows.isMoving,
    /** For each thing on it. */
    controls: {
      selected,
      moving: plan.moving,
      stop,
      onFocus,
      /** What was picked up stays where it was left. */
      onBlur: arrows.save,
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
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const keys = keysOf({ ...item, at }, canEdit, selection, { arrows, isFixed, onRemove: plan.onRemove });
        const act = keys[event.key];
        if (act) act();
        else if (!(movesWithArrows(item) && arrows.nudge(event, item, at)) && !walk(event.key, at)) return;
        event.preventDefault();
      },
    },
  };
}
