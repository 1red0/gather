"use client";

import { useEffect, useRef, type PointerEvent, type RefObject } from "react";

import { snap } from "../model/room/geometry";
import type { Item, Moving } from "../model/room/items";
import type { Point } from "../model/room/types";
import { onPlan } from "./plan-point";
import { useEdgeScroll } from "./useEdgeScroll";
import { isFloor } from "./useFloorPan";
import { useKeyFirst } from "./useKeyFirst";

/** A finger or mouse that wobbles less than this, in pixels, is still a tap. */
const TAP_WOBBLE_PX = 6;
/** A finger lifts what it rests on after this long; one that moves sooner scrolls the page. */
const HOLD_MS = 250;
/** Something this near to being in line with its neighbours, in pixels, goes there; never from further than so many metres. */
const CATCH_PX = 6;
const CATCH_METRES = 0.3;

/** Where something is on its way, and the tables that go along. */
export type Carried = Pick<Moving, "at" | "others">;

interface Drag {
  item: Item;
  pointerId: number;
  /** Where the pointer went down, on the screen. */
  start: Point;
  /** The same on the plan, which may scroll meanwhile. */
  grabbed: Point;
  origin: Point;
  /** Where the item and its group are now, once it moved (kept here: pointerup can come before React re-renders). */
  now: Carried | null;
  /** Whether it moves with the pointer: at once with a mouse, after a short hold with a finger. */
  isLifted: boolean;
  hold?: number;
}

/** The drawing, and the box it scrolls in. */
export interface PlanRefs {
  svg: RefObject<SVGSVGElement | null>;
  canvas: RefObject<HTMLElement | null>;
}

export interface ItemMoves {
  halfOf: (item: Item) => Point;
  /** Where something ends that goes from here to there: inside the room, with its group. */
  carry: (item: Item, from: Point, to: Point) => Carried;
  /** The same place, or one in line with a neighbour that is within reach. */
  align: (item: Item, at: Point, from: Point, reach: number) => Point;
  /** Whether it is locked where it is: a press on it is only ever a tap. */
  isFixed: (item: Item) => boolean;
  /** Shows an item on its way; null when it has stopped. */
  onMoving: (moving: Moving | null) => void;
  onMoved: (moving: Moving) => void;
}

const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

const pointerAt = ({ clientX, clientY }: PointerEvent): Point => ({ x: clientX, y: clientY });

/**
 * While something is lifted the page doesn't scroll under the finger. CSS
 * touch-action can't say this: it is read when the finger goes down, before
 * the hold. A second finger lets go of it: two fingers zoom.
 */
function useTouches(svg: RefObject<SVGSVGElement | null>, drag: RefObject<Drag | null>, letGo: () => void) {
  const latest = useRef(letGo);
  useEffect(() => {
    latest.current = letGo;
  });
  useEffect(() => {
    const plan = svg.current;
    if (!plan) return;
    const onStart = ({ touches }: TouchEvent) => {
      if (touches.length > 1) latest.current();
    };
    const onMove = (event: TouchEvent) => {
      if (drag.current?.isLifted) event.preventDefault();
    };
    // A long press opens the phone's menu over what was just lifted.
    const onMenu = (event: Event) => {
      if (drag.current?.isLifted) event.preventDefault();
    };
    plan.addEventListener("touchstart", onStart, { passive: true });
    plan.addEventListener("touchmove", onMove, { passive: false });
    plan.addEventListener("contextmenu", onMenu);
    return () => {
      plan.removeEventListener("touchstart", onStart);
      plan.removeEventListener("touchmove", onMove);
      plan.removeEventListener("contextmenu", onMenu);
    };
  }, [svg, drag]);
}

/** Escape puts back what is dragged; what it would do elsewhere waits. */
const putsBack = (event: KeyboardEvent, drag: Drag | null) => event.key === "Escape" && Boolean(drag?.now);

/** Where what is dragged goes, to stay under the pointer. */
function placeUnder(
  pointer: Point,
  { grabbed, origin, item }: Drag,
  svg: SVGSVGElement | null,
  moves: ItemMoves,
): Carried {
  const now = onPlan(svg, pointer);
  const reach = Math.min(CATCH_METRES, onPlan(svg, { x: pointer.x + CATCH_PX, y: pointer.y }).x - now.x);
  const wanted = { x: snap(origin.x + now.x - grabbed.x), y: snap(origin.y + now.y - grabbed.y) };
  return moves.carry(item, origin, moves.align(item, wanted, origin, reach));
}

/** Dragging tables and room items over the plan; a press that doesn't move is a tap. */
export function useItemDrag(
  { svg, canvas }: PlanRefs,
  moves: ItemMoves,
  {
    onTap,
    onTapFloor,
  }: { onTap: (item: Item, event: PointerEvent) => void; onTapFloor: (event: PointerEvent) => void },
) {
  const edge = useEdgeScroll(canvas);
  const drag = useRef<Drag | null>(null);

  function letGo() {
    window.clearTimeout(drag.current?.hold);
    edge.stop();
    drag.current = null;
    moves.onMoving(null);
  }
  useTouches(svg, drag, letGo);
  useKeyFirst((event) => putsBack(event, drag.current), letGo);

  function lift() {
    const { current } = drag;
    if (!current) return;
    drag.current = { ...current, isLifted: true };
    if ("vibrate" in navigator) navigator.vibrate(10);
    moves.onMoving({ ...current.item, at: current.origin, byFinger: true });
  }

  function start(event: PointerEvent, item: Item, origin: Point) {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const pressed = { item, pointerId: event.pointerId, start: pointerAt(event), origin, now: null };
    const [isFinger, isFree] = [event.pointerType === "touch", !moves.isFixed(item)];
    drag.current = { ...pressed, grabbed: onPlan(svg.current, pressed.start), isLifted: isFree && !isFinger };
    if (isFree && isFinger) drag.current.hold = window.setTimeout(lift, HOLD_MS);
  }

  function follow(pointer: Point) {
    const { current } = drag;
    if (!current) return;
    const now = placeUnder(pointer, current, svg.current, moves);
    drag.current = { ...current, now };
    moves.onMoving({ ...current.item, ...now, byFinger: current.hold !== undefined });
  }

  function onPointerMove(event: PointerEvent) {
    const current = drag.current;
    if (current?.pointerId !== event.pointerId) return;
    const now = pointerAt(event);
    if (!current.now && apart(now, current.start) < TAP_WOBBLE_PX) return;
    // The finger scrolls.
    if (!current.isLifted) return letGo();
    follow(now);
    edge.hold(now, () => follow(now));
  }

  function onPointerUp(event: PointerEvent) {
    const current = drag.current;
    if (!current && isFloor(event)) onTapFloor(event);
    if (current?.pointerId !== event.pointerId) return;
    const { item, now, origin } = current;
    letGo();
    // A drag only moves: the sheet on a phone would hide where the table landed.
    if (!now) onTap(item, event);
    else if (now.at.x !== origin.x || now.at.y !== origin.y) moves.onMoved({ ...item, ...now });
  }

  return { start, handlers: { onPointerMove, onPointerUp, onPointerCancel: letGo } };
}
