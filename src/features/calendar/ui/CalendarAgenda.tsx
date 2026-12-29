"use client";

import { longDate } from "@/shared/client/event-details";
import { capitalize } from "@/shared/client/format";
import { t } from "@/shared/i18n";
import { usePlanner } from "@/shared/ui/PlannerContext";

import { byDay, type CalendarItem } from "../model/calendar";
import { AgendaRow } from "./AgendaRow";

/** What is on a day, or on each day of a month, as a list. */
export function CalendarAgenda({
  items,
  today,
  day,
  ticking,
  onOpen,
  onTick,
}: {
  items: CalendarItem[];
  today: string;
  /** The day it is about; null for the whole month. */
  day: string | null;
  /** Tasks being ticked, by id, with what was picked. */
  ticking: ReadonlyMap<number, boolean>;
  onOpen: (item: CalendarItem) => void;
  onTick: (item: CalendarItem) => void;
}) {
  const { canEdit } = usePlanner();

  const list = (listed: CalendarItem[]) => (
    <ul className="agenda-list">
      {listed.map((item) => {
        const picked = item.kind === "task" && item.record ? ticking.get(item.record.id) : undefined;
        return (
          <AgendaRow
            key={item.key}
            item={picked === undefined ? item : { ...item, done: picked }}
            today={today}
            canTick={canEdit && picked === undefined}
            onOpen={() => onOpen(item)}
            onTick={() => onTick(item)}
          />
        );
      })}
    </ul>
  );

  if (day) return list(items);
  return [...byDay(items)].map(([date, onDay]) => (
    <section className="agenda-day" key={date} aria-label={longDate(date)}>
      <h3>
        {capitalize(longDate(date))}
        {date === today && <span className="agenda-today">{t("Today")}</span>}
      </h3>
      {list(onDay)}
    </section>
  ));
}
