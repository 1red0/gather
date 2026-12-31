"use client";

import { useRef, type PointerEvent, type RefObject } from "react";

/** A mouse that wobbles less than this, in pixels, still clicks. */
const CLICK_WOBBLE_PX = 4;

export const isFloor = ({ target, currentTarget }: PointerEvent) =>
  target === currentTarget || (target instanceof Element && target.classList.contains("room-floor"));

/** A mouse moves around the zoomed plan by dragging its floor; a finger already scrolls it. */
export function useFloorPan(box: RefObject<HTMLElement | null>) {
  const pan = useRef<{ x: number; y: number; left: number; top: number; hasMoved: boolean } | null>(null);
  return {
    start: (event: PointerEvent) => {
      const area = box.current;
      if (!area || event.pointerType !== "mouse" || event.button !== 0 || !isFloor(event)) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      pan.current = {
        x: event.clientX,
        y: event.clientY,
        left: area.scrollLeft,
        top: area.scrollTop,
        hasMoved: false,
      };
    },
    move: ({ clientX, clientY }: PointerEvent) => {
      const { current } = pan;
      if (!current) return;
      const [x, y] = [clientX - current.x, clientY - current.y];
      current.hasMoved ||= Math.hypot(x, y) >= CLICK_WOBBLE_PX;
      if (current.hasMoved) box.current?.scrollTo(current.left - x, current.top - y);
    },
    /** Whether the plan was dragged: then it was no click. */
    end: (): boolean => {
      const hasMoved = pan.current?.hasMoved ?? false;
      pan.current = null;
      return hasMoved;
    },
  };
}
