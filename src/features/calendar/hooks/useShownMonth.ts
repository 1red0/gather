"use client";

import { useState } from "react";

import { addMonths, monthOf } from "../model/calendar";

/** The month on screen and the day picked in it; without one, the panel beside it is about the whole month. */
export function useShownMonth(today: string) {
  const [month, setMonth] = useState(() => monthOf(today));
  const [selected, setSelected] = useState<string | null>(null);

  function showDay(day: string | null) {
    setSelected(day);
    if (day) setMonth(monthOf(day));
  }

  return {
    month,
    selected,
    /** Another month, as a whole. */
    showMonth: (next: string) => {
      setMonth(next);
      setSelected(null);
    },
    /** So many months on or back, as a whole. */
    stepMonth: (step: number) => {
      setMonth((current) => addMonths(current, step));
      setSelected(null);
    },
    /** Picks a day, in whatever month; null for the whole month. */
    showDay,
    /** Picks a day, or lets it go when it was picked. */
    toggleDay: (day: string) => {
      setSelected(day === selected ? null : day);
      setMonth(monthOf(day));
    },
  };
}

export type ShownMonth = ReturnType<typeof useShownMonth>;
