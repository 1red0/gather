"use client";

import { useRef, useState, type PointerEvent, type RefObject } from "react";

import { boxBetween } from "../model/room/group";
import type { Box, Point } from "../model/room/types";
import { onPlan } from "./plan-point";
import { isFloor } from "./useFloorPan";

/** A mouse that wobbles less than this, in pixels, still clicks. */
const CLICK_WOBBLE_PX = 4;

/** Drawing a box on the floor with the mouse, around what is to be picked. */
export function useBoxPick(svg: RefObject<SVGSVGElement | null>, onPicked: (box: Box) => void) {
  const start = useRef<Point | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const pointer = ({ clientX, clientY }: PointerEvent): Point => ({ x: clientX, y: clientY });

  return {
    /** The box as it is now, in metres. */
    box,
    /** Whether a box was started: the floor stays where it is. */
    start: (event: PointerEvent): boolean => {
      if (event.pointerType !== "mouse" || event.button !== 0 || !isFloor(event)) return false;
      event.currentTarget.setPointerCapture(event.pointerId);
      start.current = pointer(event);
      return true;
    },
    move: (event: PointerEvent) => {
      const { current } = start;
      const now = pointer(event);
      if (!current || (!box && Math.hypot(now.x - current.x, now.y - current.y) < CLICK_WOBBLE_PX)) return;
      setBox(boxBetween(onPlan(svg.current, current), onPlan(svg.current, now)));
    },
    /** Whether a box was drawn: then it was no click. */
    end: (isKept: boolean): boolean => {
      start.current = null;
      setBox(null);
      if (box && isKept) onPicked(box);
      return box !== null;
    },
  };
}
