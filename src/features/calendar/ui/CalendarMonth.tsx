"use client";

import { useRef } from "react";

import { locale } from "@/shared/i18n";
import { itemAt } from "@/shared/item-at";

import { useDayFocus } from "../hooks/useDayFocus";
import { useItemDrag } from "../hooks/useItemDrag";
import { byDay, weeksOf, type CalendarItem } from "../model/calendar";
import { CalendarDay } from "./CalendarDay";

const weekday = (day: string, width: "short" | "long") =>
  new Date(`${day}T12:00:00`).toLocaleDateString(locale(), { weekday: width });

function WeekdayNames({ week }: { week: string[] }) {
  return (
    <thead>
      <tr>
        {week.map((day) => (
          <th key={day} scope="col" abbr={weekday(day, "long")}>
            {weekday(day, "short")}
          </th>
        ))}
      </tr>
    </thead>
  );
}

/** A month as a grid of days, each with what is on it. */
export function CalendarMonth({
  month,
  items,
  today,
  selected,
  canEdit,
  onSelect,
  onMonth,
  onOpen,
  onMove,
}: {
  month: string;
  items: CalendarItem[];
  today: string;
  selected: string | null;
  canEdit: boolean;
  onSelect: (day: string) => void;
  onMonth: (month: string) => void;
  onOpen: (item: CalendarItem) => void;
  onMove: (item: CalendarItem, day: string) => void;
}) {
  const days = byDay(items);
  const weeks = weeksOf(month);
  const table = useRef<HTMLTableElement>(null);
  const { reachable, setReached, onKeyDown } = useDayFocus(table, { month, preferred: [selected, today], onMonth });
  const drag = useItemDrag(onMove);

  function select(day: string) {
    setReached(day);
    onSelect(day);
  }

  return (
    <table className="calendar-grid" ref={table}>
      <WeekdayNames week={itemAt(weeks, 0)} />
      <tbody>
        {weeks.map((week) => (
          <tr key={week[0]}>
            {week.map((day) => (
              <CalendarDay
                key={day}
                day={day}
                items={days.get(day) ?? []}
                state={{ month, today, selected, reachable, canEdit }}
                drag={drag}
                onSelect={select}
                onKeyDown={onKeyDown}
                onOpen={onOpen}
              />
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
