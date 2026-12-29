"use client";

import type { KeyboardEvent } from "react";

import { formatDate } from "@/shared/client/format";
import { t, tn } from "@/shared/i18n";

import type { ItemDrag } from "../hooks/useItemDrag";
import { canMove, itemClass, monthOf, type CalendarItem } from "../model/calendar";
import { CalendarIcon } from "./CalendarIcon";

/** Items written out in a day; the rest are counted. */
const SHOWN = 3;
/** Dots on a day, on phones. */
const DOTS = 4;

/** The month a day is drawn in, and what is picked there. */
export interface MonthState {
  month: string;
  today: string;
  selected: string | null;
  /** The one day in the Tab order. */
  reachable: string;
  canEdit: boolean;
}

function DayItem({
  item,
  today,
  draggable,
  drag,
  onOpen,
}: {
  item: CalendarItem;
  today: string;
  draggable: boolean;
  drag: ItemDrag;
  onOpen: (item: CalendarItem) => void;
}) {
  return (
    <button
      className={`calendar-item ${itemClass(item, today)}`}
      type="button"
      // The keyboard gets to the same items in the list beside the month.
      tabIndex={-1}
      title={[item.title, item.detail].filter(Boolean).join(" · ")}
      draggable={draggable}
      {...drag.handleFor(item)}
      onClick={() => onOpen(item)}
    >
      <CalendarIcon item={item} />
      <span>{item.title}</span>
    </button>
  );
}

function dayClass(day: string, { month, today, selected }: MonthState, over: string | null) {
  const classes = [
    day === today && "is-today",
    day === selected && "is-selected",
    monthOf(day) !== month && "is-outside",
    day < today && "is-past",
    day === over && "is-over",
  ];
  return classes.filter(Boolean).join(" ") || undefined;
}

/** One day of the month: its number, and what is on it (dots on phones). */
export function CalendarDay({
  day,
  items,
  state,
  drag,
  onSelect,
  onKeyDown,
  onOpen,
}: {
  day: string;
  items: CalendarItem[];
  state: MonthState;
  drag: ItemDrag;
  onSelect: (day: string) => void;
  onKeyDown: (event: KeyboardEvent, day: string) => void;
  onOpen: (item: CalendarItem) => void;
}) {
  const { today, selected, reachable, canEdit } = state;
  const written = items.length > SHOWN ? SHOWN - 1 : SHOWN;
  const count = items.length ? tn(items.length, "{n} item", "{n} items") : t("nothing");
  return (
    <td className={dayClass(day, state, drag.over)} {...drag.targetFor(day)}>
      <button
        className="calendar-day"
        type="button"
        data-day={day}
        tabIndex={day === reachable ? 0 : -1}
        aria-pressed={day === selected}
        aria-current={day === today ? "date" : undefined}
        aria-label={`${formatDate(day)}: ${count}`}
        onClick={() => onSelect(day)}
        onKeyDown={(event) => onKeyDown(event, day)}
      >
        <span className="calendar-number">{Number(day.slice(8))}</span>
        <span className="calendar-dots">
          {items.slice(0, DOTS).map((item) => (
            <span key={item.key} className={itemClass(item, today)} />
          ))}
        </span>
      </button>
      {items.length > 0 && (
        <div className="calendar-items">
          {items.slice(0, written).map((item) => (
            <DayItem
              key={item.key}
              item={item}
              today={today}
              draggable={canEdit && canMove(item)}
              drag={drag}
              onOpen={onOpen}
            />
          ))}
          {items.length > SHOWN && (
            <span className="calendar-more">{t("+{n} more", { n: items.length - written })}</span>
          )}
        </div>
      )}
    </td>
  );
}
