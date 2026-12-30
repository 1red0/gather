"use client";

import type { WeddingDates } from "@/shared/client/event-details";
import { useState } from "react";

import { useBudgetFigures } from "@/features/expenses/hooks/useBudgetFigures";
import { FALLBACK_RATE } from "@/shared/domain/currency";
import type { PlannerData } from "@/shared/domain/records";
import { usePlanner } from "@/shared/ui/PlannerContext";

import { CALENDAR_KINDS, calendarItems, type CalendarKind } from "../model/calendar";

/** Everything with a date, without the kinds that are hidden. */
export function useCalendarItems(data: PlannerData, event: WeddingDates) {
  const { currency, exchangeRate, formatMoney, seesBudget } = usePlanner();
  const { payments } = useBudgetFigures(data);
  const [hidden, setHidden] = useState<ReadonlySet<CalendarKind>>(new Set());
  const rate = exchangeRate?.rate ?? FALLBACK_RATE.rate;
  const all = calendarItems(data, payments, event, { currency, rate, format: formatMoney });

  function toggleKind(kind: CalendarKind) {
    const next = new Set(hidden);
    if (!next.delete(kind)) next.add(kind);
    setHidden(next);
  }

  const kinds = CALENDAR_KINDS.filter((kind) => seesBudget || (kind !== "due" && kind !== "paid"));
  return {
    items: all.filter((item) => kinds.includes(item.kind) && !hidden.has(item.kind)),
    kinds,
    hidden,
    toggleKind,
  };
}
