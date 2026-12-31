"use client";

import { useEffect, useRef, type RefObject } from "react";

import type { PickedParties } from "../model/picked-parties";
import { isPhone } from "./usePlanSpace";
import type { ShownOnPlan } from "./useSelectedItem";

/** On a phone the plan comes into view when it opens, and when a guest is picked, to tap their table. */
export function usePhoneView(
  plan: RefObject<HTMLElement | null>,
  canvas: RefObject<HTMLElement | null>,
  { tab, shown }: ShownOnPlan,
  picked: PickedParties | null,
) {
  // A table that it opens with comes into view by itself.
  const cameFor = useRef<ShownOnPlan["shown"]>(null);
  useEffect(() => {
    if (tab !== "tables" || !isPhone()) return;
    if (cameFor.current === shown) plan.current?.scrollIntoView({ block: "start" });
    cameFor.current = shown;
  }, [plan, tab, shown]);

  const pickedKey = tab === "tables" ? picked?.since : undefined;
  useEffect(() => {
    if (pickedKey !== undefined && isPhone()) canvas.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [pickedKey, canvas]);
}
