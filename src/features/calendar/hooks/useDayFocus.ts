"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";

import { addDays } from "@/shared/domain/dates";

import { addMonths, monthOf, sameDayIn } from "../model/calendar";

const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

/** The day an arrow or page key leads to from another; null for any other key. */
function dayFor(key: string, day: string): string | null {
  const step = STEPS[key];
  if (step !== undefined) return addDays(day, step);
  if (key === "PageUp" || key === "PageDown") return sameDayIn(addMonths(monthOf(day), key === "PageUp" ? -1 : 1), day);
  return null;
}

/** One day at a time is in the Tab order; the arrow keys move through the rest, into other months too. */
export function useDayFocus(
  table: RefObject<HTMLTableElement | null>,
  { month, preferred, onMonth }: { month: string; preferred: Array<string | null>; onMonth: (month: string) => void },
) {
  const [reached, setReached] = useState<string | null>(null);
  const toFocus = useRef<string | null>(null);

  useEffect(() => {
    if (!toFocus.current) return;
    table.current?.querySelector<HTMLElement>(`[data-day="${toFocus.current}"]`)?.focus();
    toFocus.current = null;
  }, [table, reached, month]);

  function onKeyDown(event: KeyboardEvent, day: string) {
    const next = dayFor(event.key, day);
    if (!next) return;
    event.preventDefault();
    toFocus.current = next;
    setReached(next);
    if (monthOf(next) !== month) onMonth(monthOf(next));
  }

  return {
    reachable: [reached, ...preferred].find((day) => day && monthOf(day) === month) ?? `${month}-01`,
    setReached,
    onKeyDown,
  };
}
