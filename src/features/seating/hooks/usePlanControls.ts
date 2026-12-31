"use client";

import { useEffect, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";

import type { SeatingTable } from "@/shared/domain/records";

import { membersOf, touchedBy } from "../model/room/group";
import { isSame, itemKey, type Item, type Moving } from "../model/room/items";
import type { Box, PlanFeature, Point, Room } from "../model/room/types";
import { tableNear, type Stop } from "../model/room/walk";
import { tableNumber } from "../model/seating";
import { planMoves } from "./plan-moves";
import { onPlan } from "./plan-point";
import { useArrowMoves } from "./useArrowMoves";
import { useBoxPick } from "./useBoxPick";
import { useFloorPan } from "./useFloorPan";
import type { Group } from "./useGroup";
import { useItemDrag, type ItemMoves, type PlanRefs } from "./useItemDrag";
import { focusItem, usePlanFocus } from "./usePlanFocus";
import type { useSelectedItem } from "./useSelectedItem";

type Selection = ReturnType<typeof useSelectedItem>;

interface Plan extends Pick<ItemMoves, "onMoving" | "onMoved"> {
  room: Room;
  tables: SeatingTable[];
  features: PlanFeature[];
  /** Where each table is now, and where it was last put down. */
  positions: Map<number, Point>;
  spots: Map<number, Point & { isWaiting?: boolean }>;
  group: Group;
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

/** What a click, a tap or Enter does: it opens one thing, or puts a table in the group or takes it out. */
function chooser({ toggle }: Selection, { isPicking, pick }: Group) {
  return (item: Item, byKeyboard: boolean, isAdding: boolean) => {
    if (item.type === "table" && (isAdding || isPicking)) pick(item.id);
    else if (!isPicking) toggle(item, byKeyboard);
  };
}
type Choose = ReturnType<typeof chooser>;

const isAdding = ({ shiftKey, ctrlKey, metaKey }: MouseEvent): boolean => shiftKey || ctrlKey || metaKey;

/** Dragging what is on the plan, the plan itself by its floor, and a box around several tables. */
function usePointer(
  refs: PlanRefs,
  moves: ItemMoves,
  stops: Stop[],
  { choose, clear, group, onBox }: { choose: Choose; clear: () => void; group: Group; onBox: (box: Box) => void },
) {
  const tapFloor = (event: PointerEvent) => {
    const at = onPlan(refs.svg.current, { x: event.clientX, y: event.clientY });
    const reach = onPlan(refs.svg.current, { x: event.clientX + MISSED_PX, y: event.clientY }).x - at.x;
    const missed = event.pointerType === "touch" && tableNear(at, stops, moves.halfOf, reach);
    if (missed) choose({ type: "table", id: missed.id }, false, false);
    else if (!group.isPicking) clear();
  };
  const drag = useItemDrag(refs, moves, {
    onTap: (item, event) => choose(item, false, isAdding(event)),
    onTapFloor: tapFloor,
  });
  const pan = useFloorPan(refs.canvas);
  const box = useBoxPick(refs.svg, onBox);
  return {
    start: drag.start,
    box: box.box,
    handlers: {
      onPointerDown(event: PointerEvent) {
        if (!(event.shiftKey || group.isPicking) || !box.start(event)) pan.start(event);
      },
      onPointerMove(event: PointerEvent) {
        box.move(event);
        pan.move(event);
        drag.handlers.onPointerMove(event);
      },
      onPointerUp(event: PointerEvent) {
        if (!box.end(true) && !pan.end()) drag.handlers.onPointerUp(event);
      },
      onPointerCancel() {
        box.end(false);
        pan.end();
        drag.handlers.onPointerCancel();
      },
    },
  };
}

/** Selecting and moving what is on the plan, by mouse, finger or keyboard. */
export function usePlanControls(refs: PlanRefs, canEdit: boolean, selection: Selection, plan: Plan) {
  const { selected } = selection;
  const { group, onMoving, onMoved } = plan;
  const { isFixed, ...where } = planMoves(plan, plan.room, group);
  const moves: ItemMoves = { ...where, isFixed, onMoving, onMoved };
  const stops = stopsOn(plan);
  const choose = chooser(selection, group);
  const clear = () => {
    selection.clear();
    group.clear();
  };
  /** The keyboard goes to the first of them, so the arrows move them all. */
  const onBox = (box: Box) => {
    const all = plan.tables.map(({ id }) => id);
    const [first, ...more] = touchedBy(box, membersOf(all, plan.tables, plan.spots));
    if (first === undefined) return;
    group.add([first, ...more]);
    focusItem(refs.svg.current, { type: "table", id: first }, { preventScroll: true });
  };
  const pointer = usePointer(refs, moves, stops, { choose, clear, group, onBox });
  const arrows = useArrowMoves(moves);
  const { stop, onFocus, walk } = usePlanFocus(refs.svg, stops);
  useFollow(refs, arrows.isMoving ? plan.moving : null);

  const movesWithArrows = (item: Item) =>
    canEdit && !isFixed(item) && (arrows.isHeld(item) || isSame(selected, item) || group.has(item));

  return {
    /** For the plan itself. */
    handlers: pointer.handlers,
    /** What is being drawn around tables to pick them. */
    box: pointer.box,
    isMovingByKeys: arrows.isMoving,
    /** For each thing on it. */
    controls: {
      selected,
      isPicked: group.has,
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
        choose(item, false, false);
      },
      onKey(event: KeyboardEvent, item: Item, at: Point) {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const opening = {
          ...selection,
          toggle: (one: Item, byKeyboard = false) => choose(one, byKeyboard, canEdit && event.shiftKey),
        };
        const keys = keysOf({ ...item, at }, canEdit, opening, { arrows, isFixed, onRemove: plan.onRemove });
        const act = keys[event.key];
        if (act) act();
        else if (!(movesWithArrows(item) && arrows.nudge(event, item, at)) && !walk(event.key, at)) return;
        event.preventDefault();
      },
    },
  };
}
