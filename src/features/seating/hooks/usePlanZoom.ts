"use client";

import { useEffect, useEffectEvent, useState, type RefObject } from "react";

import type { Point } from "../model/room/types";
import { clampZoom } from "../model/room/view";
import { lastView, rememberView } from "./last-view";
import { onPlan } from "./plan-point";
import { middleOf, usePlanSpot } from "./usePlanSpot";

/** The point between two fingers, and how far apart they are. */
function fingers({ touches }: TouchEvent): { middle: Point; apart: number } | null {
  const [a, b] = [touches[0], touches[1]];
  if (!a || !b || touches.length !== 2) return null;
  return {
    middle: { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 },
    apart: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
  };
}

/** A notch of a mouse's wheel counts for no more than this; a trackpad sends many small steps. */
const WHEEL_STEP = 30;

type ZoomAt = (next: number, spot: Point, at: Point) => void;

function usePinch(
  svg: RefObject<SVGSVGElement | null>,
  box: RefObject<HTMLElement | null>,
  zoom: number,
  zoomAt: ZoomAt,
) {
  const zoomNow = useEffectEvent(() => zoom);
  const change = useEffectEvent(zoomAt);
  useEffect(() => {
    const area = box.current;
    if (!area) return;
    let pinch: { spot: Point; apart: number; zoom: number } | null = null;
    const onStart = (event: TouchEvent) => {
      const two = fingers(event);
      pinch = two && { spot: onPlan(svg.current, two.middle), apart: two.apart, zoom: zoomNow() };
    };
    const onMove = (event: TouchEvent) => {
      const two = fingers(event);
      if (!pinch || !two) return;
      // The plan zooms, not the page.
      event.preventDefault();
      change((pinch.zoom * two.apart) / pinch.apart, pinch.spot, two.middle);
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
}

/** Ctrl with the wheel, which is also what a trackpad's two fingers send. */
function useWheel(
  svg: RefObject<SVGSVGElement | null>,
  box: RefObject<HTMLElement | null>,
  zoom: number,
  zoomAt: ZoomAt,
) {
  const onWheel = useEffectEvent((event: WheelEvent) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    const step = Math.max(-WHEEL_STEP, Math.min(WHEEL_STEP, event.deltaY));
    const at = { x: event.clientX, y: event.clientY };
    zoomAt(zoom * Math.exp(-step / 100), onPlan(svg.current, at), at);
  });
  useEffect(() => {
    const area = box.current;
    const listener = (event: WheelEvent) => onWheel(event);
    area?.addEventListener("wheel", listener, { passive: false });
    return () => area?.removeEventListener("wheel", listener);
  }, [box]);
}

/**
 * Zooming the plan with the buttons, two fingers or Ctrl and the wheel: what is
 * in the middle, between the fingers or under the pointer stays there. With
 * `opening` it starts at that zoom and spot, or where this device last left it.
 */
export function usePlanZoom(
  svg: RefObject<SVGSVGElement | null>,
  box: RefObject<HTMLElement | null>,
  opening?: { zoom: number; spot: Point | undefined },
) {
  const [last] = useState(() => (opening ? lastView() : null));
  const [chosen, setChosen] = useState(last?.zoom);
  const zoom = clampZoom(chosen ?? opening?.zoom ?? 1);
  const keep = usePlanSpot(
    svg,
    box,
    zoom,
    opening && { first: last?.spot ?? opening.spot, onRest: (spot) => rememberView({ spot }) },
  );

  const zoomAt: ZoomAt = (wanted, spot, at) => {
    const next = clampZoom(wanted);
    if (next === zoom) return;
    keep(spot, at);
    setChosen(next);
    if (opening) rememberView({ zoom: next });
  };
  usePinch(svg, box, zoom, zoomAt);
  useWheel(svg, box, zoom, zoomAt);

  return {
    zoom,
    onZoom(next: number) {
      const at = middleOf(box.current);
      zoomAt(next, onPlan(svg.current, at), at);
    },
  };
}
