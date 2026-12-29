"use client";

import { useEffect, useRef, type PointerEvent, type RefObject } from "react";

import { clampToRoom, snap } from "../model/room/geometry";
import type { Item, Moving } from "../model/room/items";
import type { Point, Room } from "../model/room/types";

/** A finger or mouse that wobbles less than this, in pixels, is still a tap. */
const TAP_WOBBLE_PX = 6;

interface Drag {
  item: Item;
  pointerId: number;
  start: Point;
  origin: Point;
  /** Where the item is now, once it moved (kept here: pointerup can come before React re-renders). */
  at: Point | null;
}

export interface ItemMoves {
  room: Room;
  halfOf: (item: Item) => Point;
  /** Shows an item on its way; null when it has stopped. */
  onMoving: (moving: Moving | null) => void;
  onMoved: (moving: Moving) => void;
}

/** A point on the screen in the plan's metres, and how many pixels a metre has. */
function onPlan(svg: SVGSVGElement | null, { clientX, clientY }: { clientX: number; clientY: number }) {
  const matrix = svg?.getScreenCTM();
  if (!matrix) return { point: { x: 0, y: 0 }, pxPerMetre: 1 };
  const { x, y } = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
  return { point: { x, y }, pxPerMetre: matrix.a };
}

/**
 * A finger on a table or item drags it instead of scrolling the page (CSS
 * touch-action is not applied to SVG shapes everywhere). Elsewhere the page scrolls.
 */
function useNoScrollOnItems(svg: RefObject<SVGSVGElement | null>, canEdit: boolean) {
  useEffect(() => {
    const plan = svg.current;
    if (!plan || !canEdit) return;
    const onTouchStart = (event: TouchEvent) => {
      const onItem = event.target instanceof Element && event.target.closest(".room-table, .room-feature");
      if (event.touches.length === 1 && onItem) event.preventDefault();
    };
    plan.addEventListener("touchstart", onTouchStart, { passive: false });
    return () => plan.removeEventListener("touchstart", onTouchStart);
  }, [svg, canEdit]);
}

/** Dragging tables and room items over the plan; a press that doesn't move is a tap. */
export function useItemDrag(
  svg: RefObject<SVGSVGElement | null>,
  canEdit: boolean,
  { room, halfOf, onMoving, onMoved }: ItemMoves,
  { onTap, onTapFloor }: { onTap: (item: Item) => void; onTapFloor: () => void },
) {
  const drag = useRef<Drag | null>(null);
  useNoScrollOnItems(svg, canEdit);

  function start(event: PointerEvent, item: Item, origin: Point) {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { item, pointerId: event.pointerId, start: onPlan(svg.current, event).point, origin, at: null };
  }

  function onPointerMove(event: PointerEvent) {
    const current = drag.current;
    if (current?.pointerId !== event.pointerId) return;
    const { point, pxPerMetre } = onPlan(svg.current, event);
    const [dx, dy] = [point.x - current.start.x, point.y - current.start.y];
    if (!current.at && Math.hypot(dx, dy) < TAP_WOBBLE_PX / pxPerMetre) return;
    const wanted = { x: snap(current.origin.x + dx), y: snap(current.origin.y + dy) };
    const at = clampToRoom(wanted, halfOf(current.item), room);
    drag.current = { ...current, at };
    onMoving({ ...current.item, at });
  }

  function onPointerUp(event: PointerEvent) {
    const current = drag.current;
    if (!current) {
      const onFloor =
        event.target === svg.current ||
        (event.target instanceof Element && event.target.classList.contains("room-floor"));
      if (onFloor) onTapFloor();
      return;
    }
    if (current.pointerId !== event.pointerId) return;
    const { item, at, origin } = current;
    drag.current = null;
    onMoving(null);
    // A drag only moves: the sheet on a phone would hide where the table landed.
    if (!at) onTap(item);
    else if (at.x !== origin.x || at.y !== origin.y) onMoved({ ...item, at });
  }

  function onPointerCancel() {
    drag.current = null;
    onMoving(null);
  }

  return { start, handlers: { onPointerMove, onPointerUp, onPointerCancel } };
}
