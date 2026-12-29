"use client";

import type { ReactNode } from "react";

import { byDay, isLate, type CalendarItem } from "../model/calendar";
import { capitalize, dueLabel } from "@/shared/client/format";
import { t } from "@/shared/i18n";

import { CalendarIcon, itemClass } from "./CalendarMonth";
import { longDate } from "@/shared/client/event-details";

interface AgendaProps {
  items: CalendarItem[];
  today: string;
  /** The day it is about; null for the whole month. */
  day: string | null;
  canEdit: boolean;
  /** Tasks being ticked, by id, with what was picked. */
  ticking: ReadonlyMap<number, boolean>;
  onOpen: (item: CalendarItem) => void;
  onTick: (item: CalendarItem) => void;
  /** Shown when there is nothing to list. */
  children: ReactNode;
}

/** What is on a day, or on each day of a month, as a list. */
export function CalendarAgenda({ items, today, day, canEdit, ticking, onOpen, onTick, children }: AgendaProps) {
  if (!items.length) return children;
  const isDone = (item: CalendarItem) => (item.record && ticking.get(item.record.id)) ?? item.done ?? false;
  const row = (item: CalendarItem) => {
    const shown = item.kind === "task" ? { ...item, done: isDone(item) } : item;
    const isOpen = shown.kind === "due" || (shown.kind === "task" && !shown.done);
    return (
      <li key={item.key} className={itemClass(shown, today)}>
        {item.kind === "task" ? (
          <label className="task-check">
            <input
              type="checkbox"
              checked={isDone(item)}
              disabled={!canEdit || ticking.has(item.record!.id)}
              onChange={() => onTick(item)}
            />
            <span className="visually-hidden">
              {isDone(item)
                ? t('Mark "{title}" as not done', { title: item.title })
                : t('Mark "{title}" as done', { title: item.title })}
            </span>
          </label>
        ) : (
          <span className="agenda-icon">
            <CalendarIcon item={item} />
          </span>
        )}
        <button className="agenda-item" type="button" onClick={() => onOpen(item)}>
          <strong>{item.title}</strong>
          <small>
            {kindName(item)}
            {item.detail && ` · ${item.detail}`}
            {isOpen && (
              <>
                {" "}
                · <span className={isLate(shown, today) ? "is-overdue" : undefined}>{dueLabel(item.date)}</span>
              </>
            )}
          </small>
        </button>
      </li>
    );
  };

  if (day) return <ul className="agenda-list">{items.map(row)}</ul>;
  return [...byDay(items)].map(([date, onDay]) => (
    <section className="agenda-day" key={date} aria-label={longDate(date)}>
      <h3>
        {capitalize(longDate(date))}
        {date === today && <span className="agenda-today">{t("Today")}</span>}
      </h3>
      <ul className="agenda-list">{onDay.map(row)}</ul>
    </section>
  ));
}

function kindName(item: CalendarItem): string {
  if (item.kind === "task") return t("To-do");
  if (item.kind === "due") return t("Payment due");
  return item.kind === "paid" ? t("Payment made") : t("Wedding");
}
