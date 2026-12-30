"use client";

import { useRef, useState, type RefObject } from "react";

import { isSame, itemKey, type Item } from "../model/room/items";
import type { Point } from "../model/room/types";
import { nextStop, stopNumbered, type Stop } from "../model/room/walk";

/** Digits typed within this time of each other make one number. */
const TYPING_MS = 1000;

/** Gives the keyboard to something on the plan. */
export const focusItem = (svg: SVGSVGElement | null, item: Item, options?: FocusOptions) =>
  svg?.querySelector<SVGGElement>(`[data-item="${itemKey(item)}"]`)?.focus(options);

/** The plan is one stop for Tab. Inside it the arrows go from one thing to the next, and a number goes to its table. */
export function usePlanFocus(svg: RefObject<SVGSVGElement | null>, stops: Stop[]) {
  const [last, setLast] = useState<Item | null>(null);
  const typed = useRef({ text: "", at: 0 });
  const go = (stop: Stop | null | undefined) => {
    if (stop) focusItem(svg.current, stop);
    return Boolean(stop);
  };
  return {
    /** What Tab goes to: where the keyboard was last, or the first table. */
    stop: stops.find((one) => isSame(one, last)) ?? stops[0] ?? null,
    onFocus: setLast,
    /** Whether the key went somewhere. */
    walk: (key: string, from: Point): boolean => {
      if (!/^\d$/.test(key)) return go(nextStop(key, from, stops));
      const now = Date.now();
      const text = now - typed.current.at < TYPING_MS ? typed.current.text + key : key;
      typed.current = { text, at: now };
      return go(stopNumbered(text, stops));
    },
  };
}
