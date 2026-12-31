"use client";

import { useEffect, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";

import type { SeatingTable } from "@/shared/domain/records";

import { halfExtentOf, isLocked, isSame, itemKey, type Item, type Moving } from "../model/room/items";
import type { PlanFeature, Point } from "../model/room/types";
import { tableNear, type Stop } from "../model/room/walk";
import { tableNumber } from "../model/seating";
import { onPlan } from "./plan-point";
import { useArrowMoves } from "./useArrowMoves";
import { useFloorPan } from "./useFloorPan";
import { useItemDrag, type ItemMoves, type PlanRefs } from "./useItemDrag";
import { usePlanFocus } from "./usePlanFocus";
import type { useSelectedItem } from "./useSelectedItem";

type Selection = ReturnType<typeof useSelectedItem>;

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
  { selected, toggle, clear }: Selection,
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
    // With nothing to close or put back, the key is for what is around the plan.
    ...((isHeld || selected) && { Escape: isHeld ? arrows.putBack : clear }),
    ...(canEdit && type === "feature" && { Delete: remove, Backspace: remove }),
  };
}

/** A finger that misses a table by less than this, in pixels, still taps it. */
const MISSED_PX = 16;

/** The plan scrolls along with what the keyboard moves. */
function useFollow({ svg }: PlanRefs, moving: Moving | null) {
  const key = moving && itemKey(moving);
  const { x, y } = moving?.at ?? {};
  useEffect(() => {
    if (key)
      svg.current?.querySelector(`[data-item="${key}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [svg, key, x, y]);
}

/** Dragging what is on the plan, and the plan itself by its floor. */
function usePointer(refs: PlanRefs, moves: ItemMoves, stops: Stop[], { toggle, clear }: Selection) {
  const tapFloor = (event: PointerEvent) => {
    const at = onPlan(refs.svg.current, { x: event.clientX, y: event.clientY });
    const reach = onPlan(refs.svg.current, { x: event.clientX + MISSED_PX, y: event.clientY }).x - at.x;
    const missed = event.pointerType === "touch" && tableNear(at, stops, moves.halfOf, reach);
    if (missed) toggle({ type: "table", id: missed.id });
    else clear();
  };
  const drag = useItemDrag(refs, moves, { onTap: (item) => toggle(item), onTapFloor: tapFloor });
  const pan = useFloorPan(refs.canvas);
  return {
    start: drag.start,
    handlers: {
      onPointerDown: pan.start,
      onPointerMove(event: PointerEvent) {
        pan.move(event);
        drag.handlers.onPointerMove(event);
      },
      onPointerUp(event: PointerEvent) {
        if (!pan.end()) drag.handlers.onPointerUp(event);
      },
      onPointerCancel() {
        pan.end();
        drag.handlers.onPointerCancel();
      },
    },
  };
}

/** Selecting and moving what is on the plan, by mouse, finger or keyboard. */
export function usePlanControls(refs: PlanRefs, canEdit: boolean, selection: Selection, plan: Plan) {
  const { selected, toggle } = selection;
  const isFixed = ({ type, id }: Item) =>
    type === "table" && plan.tables.some((table) => table.id === id && isLocked(table));
  const moves: ItemMoves = {
    ...plan,
    isFixed,
    halfOf: (item) => halfExtentOf(item, plan.tables, plan.features),
  };
  const stops = stopsOn(plan);
  const pointer = usePointer(refs, moves, stops, selection);
  const arrows = useArrowMoves(moves);
  const { stop, onFocus, walk } = usePlanFocus(refs.svg, stops);
  useFollow(refs, arrows.isMoving ? plan.moving : null);

  const movesWithArrows = (item: Item) => canEdit && !isFixed(item) && (arrows.isHeld(item) || isSame(selected, item));

  return {
    /** For the plan itself. */
    handlers: pointer.handlers,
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
        pointer.start(event, item, at);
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
