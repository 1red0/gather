"use client";

import { useEffect, useRef, type RefObject } from "react";

import type { Party } from "../model/seating";
import { isPhone } from "./usePlanSpace";
import type { ShownOnPlan } from "./useSelectedItem";

/** On a phone the plan comes into view when it opens, and when a guest is picked, to tap their table. */
export function usePhoneView(
  plan: RefObject<HTMLElement | null>,
  canvas: RefObject<HTMLElement | null>,
  { tab, shown }: ShownOnPlan,
  picked: Party | null,
) {
  // A table that it opens with comes into view by itself.
  const opensWith = useRef(shown);
  useEffect(() => {
    if (isPhone() && !opensWith.current) plan.current?.scrollIntoView({ block: "start" });
  }, [plan]);

  const pickedKey = tab === "tables" ? picked?.key : undefined;
  useEffect(() => {
    if (pickedKey !== undefined && isPhone()) canvas.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [pickedKey, canvas]);
}
