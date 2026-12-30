"use client";

import type { WeddingDates } from "@/shared/client/event-details";
import { useState } from "react";

import { useBudgetFigures } from "@/features/expenses/hooks/useBudgetFigures";
import { FALLBACK_RATE } from "@/shared/domain/currency";
import type { PlannerData } from "@/shared/domain/records";
import { usePlanner } from "@/shared/ui/PlannerContext";

import { calendarItems, type CalendarKind } from "../model/calendar";

/** Everything with a date, without the kinds that are hidden. */
export function useCalendarItems(data: PlannerData, event: WeddingDates) {
  const { currency, exchangeRate, formatMoney } = usePlanner();
  const { payments } = useBudgetFigures(data);
  const [hidden, setHidden] = useState<ReadonlySet<CalendarKind>>(new Set());
  const rate = exchangeRate?.rate ?? FALLBACK_RATE.rate;
  const all = calendarItems(data, payments, event, { currency, rate, format: formatMoney });

  function toggleKind(kind: CalendarKind) {
    const next = new Set(hidden);
    if (!next.delete(kind)) next.add(kind);
    setHidden(next);
  }

  return {
    items: all.filter((item) => !hidden.has(item.kind)),
    /** What the hidden kinds keep off the screen. */
    hiddenItems: all.filter((item) => hidden.has(item.kind)),
    hidden,
    toggleKind,
    showKinds: (kinds: CalendarKind[]) => setHidden(new Set([...hidden].filter((kind) => !kinds.includes(kind)))),
  };
}
