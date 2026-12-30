"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";

import type { Point } from "../model/room/types";
import { clampZoom } from "../model/room/view";
import { onPlan, onScreen } from "./plan-point";

/** The point between two fingers, and how far apart they are. */
function fingers({ touches }: TouchEvent): { middle: Point; apart: number } | null {
  const [a, b] = [touches[0], touches[1]];
  if (!a || !b || touches.length !== 2) return null;
  return {
    middle: { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 },
    apart: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
  };
}

function middleOf(box: HTMLElement | null): Point {
  const { left, top, width, height } = box?.getBoundingClientRect() ?? { left: 0, top: 0, width: 0, height: 0 };
  return { x: left + width / 2, y: top + height / 2 };
}

/** Zooming the plan with the buttons or two fingers: what is in the middle, or between the fingers, stays there. */
export function usePlanZoom(svg: RefObject<SVGSVGElement | null>, box: RefObject<HTMLElement | null>) {
  const [zoom, setZoom] = useState(1);
  /** The spot on the plan that stays, and where on the screen. */
  const kept = useRef<{ spot: Point; at: Point } | null>(null);
  const latest = useRef(zoom);

  useLayoutEffect(() => {
    latest.current = zoom;
    if (!kept.current || !box.current) return;
    const { spot, at } = kept.current;
    const now = onScreen(svg.current, spot);
    box.current.scrollBy(now.x - at.x, now.y - at.y);
    kept.current = null;
  }, [zoom, svg, box]);

  useEffect(() => {
    const area = box.current;
    if (!area) return;
    let pinch: { spot: Point; apart: number; zoom: number } | null = null;
    const onStart = (event: TouchEvent) => {
      const two = fingers(event);
      pinch = two && { spot: onPlan(svg.current, two.middle), apart: two.apart, zoom: latest.current };
    };
    const onMove = (event: TouchEvent) => {
      const two = fingers(event);
      if (!pinch || !two) return;
      // The plan zooms, not the page.
      event.preventDefault();
      kept.current = { spot: pinch.spot, at: two.middle };
      setZoom(clampZoom((pinch.zoom * two.apart) / pinch.apart));
    };
    const onEnd = () => (pinch = null);
    area.addEventListener("touchstart", onStart, { passive: true });
    area.addEventListener("touchmove", onMove, { passive: false });
    area.addEventListener("touchend", onEnd);
    area.addEventListener("touchcancel", onEnd);
    return () => {
      area.removeEventListener("touchstart", onStart);
      area.removeEventListener("touchmove", onMove);
      area.removeEventListener("touchend", onEnd);
      area.removeEventListener("touchcancel", onEnd);
    };
  }, [svg, box]);

  return {
    zoom,
    onZoom(next: number) {
      const at = middleOf(box.current);
      kept.current = { spot: onPlan(svg.current, at), at };
      setZoom(next);
    },
  };
}
