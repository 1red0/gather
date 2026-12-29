"use client";

import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from "react";

import {
  addDays,
  addMonths,
  byDay,
  canMove,
  isLate,
  monthOf,
  sameDayIn,
  weeksOf,
  type CalendarItem,
} from "../model/calendar";
import { formatDate } from "@/shared/client/format";
import { locale, t, tn } from "@/shared/i18n";

import { PlaceIcon } from "@/shared/ui/PlaceIcon";
import { NavIcon } from "@/shared/ui/Icons";

/** Items written out in a day; the rest are counted. */
const SHOWN = 3;
const KIND_ICON = { task: "tasks", due: "clock", paid: "check" } as const;

/** The drawing for what an item is; the wedding's places have their own. */
export function CalendarIcon({ item }: { item: CalendarItem }) {
  if (item.kind !== "event") return <NavIcon name={KIND_ICON[item.kind]} />;
  return item.moment && item.moment !== "deadline" ? (
    <PlaceIcon kind={item.moment} bare />
  ) : (
    <NavIcon name="invitations" />
  );
}

/** Its colour and state, as classes. */
export function itemClass(item: CalendarItem, today: string): string {
  return `is-${item.moment ?? item.kind}${item.done ? " is-done" : ""}${isLate(item, today) ? " is-late" : ""}`;
}

/** The day an arrow or page key leads to from another; null for any other key. */
function dayFor(key: string, day: string): string | null {
  const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
  if (key in steps) return addDays(day, steps[key]);
  if (key === "PageUp" || key === "PageDown") return sameDayIn(addMonths(monthOf(day), key === "PageUp" ? -1 : 1), day);
  return null;
}

interface CalendarMonthProps {
  month: string;
  items: CalendarItem[];
  today: string;
  selected: string | null;
  canEdit: boolean;
  onSelect: (day: string) => void;
  onMonth: (month: string) => void;
  onOpen: (item: CalendarItem) => void;
  onMove: (item: CalendarItem, day: string) => void;
}

/** A month as a grid of days, each with what is on it (dots on phones). */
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
}: CalendarMonthProps) {
  const days = byDay(items);
  const weeks = weeksOf(month);
  const table = useRef<HTMLTableElement>(null);
  // One day at a time is in the Tab order; the arrow keys move through the rest.
  const [reached, setReached] = useState<string | null>(null);
  const toFocus = useRef<string | null>(null);
  const reachable = [reached, selected, today].find((day) => day && monthOf(day) === month) ?? `${month}-01`;
  const [dragged, setDragged] = useState<CalendarItem | null>(null);
  const [over, setOver] = useState<string | null>(null);

  useEffect(() => {
    if (!toFocus.current) return;
    table.current?.querySelector<HTMLElement>(`[data-day="${toFocus.current}"]`)?.focus();
    toFocus.current = null;
  }, [reached, month]);

  function onKeyDown(event: KeyboardEvent, day: string) {
    const next = dayFor(event.key, day);
    if (!next) return;
    event.preventDefault();
    toFocus.current = next;
    setReached(next);
    if (monthOf(next) !== month) onMonth(monthOf(next));
  }

  function stopDragging() {
    setDragged(null);
    setOver(null);
  }

  const dropTarget = (day: string) =>
    dragged && {
      onDragOver: (event: DragEvent) => {
        event.preventDefault();
        setOver(day);
      },
      onDrop: (event: DragEvent) => {
        event.preventDefault();
        stopDragging();
        if (day !== dragged.date) onMove(dragged, day);
      },
    };

  const weekday = (day: string, width: "short" | "long") =>
    new Date(`${day}T12:00:00`).toLocaleDateString(locale(), { weekday: width });

  return (
    <table className="calendar-grid" ref={table}>
      <thead>
        <tr>
          {weeks[0].map((day) => (
            <th key={day} scope="col" abbr={weekday(day, "long")}>
              {weekday(day, "short")}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeks.map((week) => (
          <tr key={week[0]}>
            {week.map((day) => {
              const onDay = days.get(day) ?? [];
              const classes = [
                day === today && "is-today",
                day === selected && "is-selected",
                monthOf(day) !== month && "is-outside",
                day < today && "is-past",
                day === over && "is-over",
              ];
              return (
                <td key={day} className={classes.filter(Boolean).join(" ") || undefined} {...dropTarget(day)}>
                  <button
                    className="calendar-day"
                    type="button"
                    data-day={day}
                    tabIndex={day === reachable ? 0 : -1}
                    aria-pressed={day === selected}
                    aria-current={day === today ? "date" : undefined}
                    aria-label={`${formatDate(day)}: ${onDay.length ? tn(onDay.length, "{n} item", "{n} items") : t("nothing")}`}
                    onClick={() => {
                      setReached(day);
                      onSelect(day);
                    }}
                    onKeyDown={(event) => onKeyDown(event, day)}
                  >
                    <span className="calendar-number">{Number(day.slice(8))}</span>
                    <span className="calendar-dots">
                      {onDay.slice(0, 4).map((item) => (
                        <span key={item.key} className={itemClass(item, today)} />
                      ))}
                    </span>
                  </button>
                  {onDay.length > 0 && (
                    <div className="calendar-items">
                      {onDay.slice(0, onDay.length > SHOWN ? SHOWN - 1 : SHOWN).map((item) => (
                        <button
                          key={item.key}
                          className={`calendar-item ${itemClass(item, today)}`}
                          type="button"
                          // The keyboard gets to the same items in the list beside the month.
                          tabIndex={-1}
                          title={[item.title, item.detail].filter(Boolean).join(" · ")}
                          draggable={canEdit && canMove(item)}
                          onDragStart={(event) => {
                            event.dataTransfer.effectAllowed = "move";
                            event.dataTransfer.setData("text/plain", item.title);
                            setDragged(item);
                          }}
                          onDragEnd={stopDragging}
                          onClick={() => onOpen(item)}
                        >
                          <CalendarIcon item={item} />
                          <span>{item.title}</span>
                        </button>
                      ))}
                      {onDay.length > SHOWN && (
                        <span className="calendar-more">{t("+{n} more", { n: onDay.length - SHOWN + 1 })}</span>
                      )}
                    </div>
                  )}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
