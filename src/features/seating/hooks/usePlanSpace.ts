"use client";

import { useLayoutEffect, useState, type RefObject } from "react";

import type { PlanSpace } from "../model/room/view";

/** The width under which the app has its phone layout (globals.css). */
const PHONE_WIDTH = 860;
export const isPhone = () => window.innerWidth <= PHONE_WIDTH;

const NOT_MEASURED: PlanSpace = { width: 0, screenHeight: 800, phone: false };

/** The space the plan has: its box's width and the screen's height, kept up to date. */
export function usePlanSpace(box: RefObject<HTMLElement | null>): PlanSpace {
  const [space, setSpace] = useState(NOT_MEASURED);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const measure = () => setSpace({ width: element.clientWidth, screenHeight: window.innerHeight, phone: isPhone() });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [box]);
  return space;
}
