"use client";

import { useEffectEvent, useLayoutEffect, useRef, type RefObject } from "react";

import type { Point } from "../model/room/types";
import { onPlan, onScreen } from "./plan-point";

/** The plan is still once it hasn't scrolled for this long. */
const STILL_MS = 250;

export function middleOf(box: HTMLElement | null): Point {
  const { left, top, width, height } = box?.getBoundingClientRect() ?? { left: 0, top: 0, width: 0, height: 0 };
  return { x: left + width / 2, y: top + height / 2 };
}

/**
 * Keeps the plan where it was looked at: whenever its drawing or its box changes
 * size (a zoom, a turned phone, the full screen), the spot in the middle stays in
 * the middle, unless `keep` asked for another spot to stay somewhere else.
 */
export function usePlanSpot(
  svg: RefObject<SVGSVGElement | null>,
  box: RefObject<HTMLElement | null>,
  zoom: number,
  { first, onRest }: { first?: Point | undefined; onRest?: ((spot: Point) => void) | undefined } = {},
) {
  const middle = useRef<Point | null>(null);
  const kept = useRef<{ spot: Point; at: Point } | null>(null);
  const rest = useEffectEvent((spot: Point) => onRest?.(spot));

  const settle = useEffectEvent(() => {
    const [area, drawing] = [box.current, svg.current];
    // Without a width it is hidden, on a phone's other tab.
    if (!area?.clientWidth || !drawing) return;
    const { spot, at } = kept.current ?? { spot: middle.current ?? first, at: middleOf(area) };
    kept.current = null;
    if (spot) {
      const now = onScreen(drawing, spot);
      area.scrollBy(now.x - at.x, now.y - at.y);
    }
    middle.current = onPlan(drawing, middleOf(area));
  });

  // At once after a zoom, as the next turn of the wheel can come before the browser tells of the new size.
  useLayoutEffect(() => {
    if (kept.current) settle();
  }, [zoom]);

  useLayoutEffect(() => {
    const [area, drawing] = [box.current, svg.current];
    if (!area || !drawing) return;
    let timer = 0;
    const onScroll = () => {
      middle.current = onPlan(drawing, middleOf(area));
      window.clearTimeout(timer);
      timer = window.setTimeout(() => middle.current && rest(middle.current), STILL_MS);
    };
    const sizes = new ResizeObserver(() => settle());
    sizes.observe(area);
    sizes.observe(drawing);
    area.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      sizes.disconnect();
      area.removeEventListener("scroll", onScroll);
    };
  }, [svg, box]);

  /** The next time the plan changes size, this spot of it stays at this place on the screen. */
  return (spot: Point, at: Point) => {
    kept.current = { spot, at };
  };
}
