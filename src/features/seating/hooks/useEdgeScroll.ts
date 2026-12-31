"use client";

import { useEffect, useRef, type RefObject } from "react";

import type { Point } from "../model/room/types";

/** This close to the plan's edge, in pixels, what is dragged takes the plan along. */
const EDGE_PX = 32;
/** The most it scrolls in a frame. */
const FASTEST_PX = 14;

/** How far to scroll one way: faster the nearer to the edge, or past it. */
function push(at: number, from: number, to: number): number {
  const into = Math.max(0, from + EDGE_PX - at) - Math.max(0, at - (to - EDGE_PX));
  return (-Math.max(-EDGE_PX, Math.min(EDGE_PX, into)) / EDGE_PX) * FASTEST_PX;
}

/** Scrolls the plan while something is held near its edge, so it can be taken to the other end of the room in one go. */
export function useEdgeScroll(box: RefObject<HTMLElement | null>) {
  const frame = useRef(0);
  const stop = () => cancelAnimationFrame(frame.current);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  return {
    stop,
    /** `onScrolled` after every step, as the pointer is then over another spot. */
    hold(at: Point, onScrolled: () => void) {
      stop();
      const step = () => {
        const area = box.current;
        if (!area) return;
        const { left, right, top, bottom } = area.getBoundingClientRect();
        const [x, y] = [area.scrollLeft, area.scrollTop];
        area.scrollBy(push(at.x, left, right), push(at.y, Math.max(0, top), Math.min(window.innerHeight, bottom)));
        if (area.scrollLeft === x && area.scrollTop === y) return;
        onScrolled();
        frame.current = requestAnimationFrame(step);
      };
      frame.current = requestAnimationFrame(step);
    },
  };
}
