"use client";

import { dueLabel } from "@/shared/client/format";
import { t } from "@/shared/i18n";

import { isLate, itemClass, type CalendarItem } from "../model/calendar";
import { CalendarIcon } from "./CalendarIcon";

function kindName({ kind }: CalendarItem): string {
  if (kind === "task") return t("To-do");
  if (kind === "due") return t("Payment due");
  return kind === "paid" ? t("Payment made") : t("Wedding");
}

function TaskCheck({ item, disabled, onTick }: { item: CalendarItem; disabled: boolean; onTick: () => void }) {
  const { title, done = false } = item;
  return (
    <label className="task-check">
      <input type="checkbox" checked={done} disabled={disabled} onChange={onTick} />
      <span className="visually-hidden">
        {done ? t('Mark "{title}" as not done', { title }) : t('Mark "{title}" as done', { title })}
      </span>
    </label>
  );
}

/** One item in the list beside the month. `item` is as it shows, with a tick that is still being saved. */
export function AgendaRow({
  item,
  today,
  canTick,
  onOpen,
  onTick,
}: {
  item: CalendarItem;
  today: string;
  canTick: boolean;
  onOpen: () => void;
  onTick: () => void;
}) {
  const isOpen = item.kind === "due" || (item.kind === "task" && !item.done);
  return (
    <li className={itemClass(item, today)}>
      {item.kind === "task" ? (
        <TaskCheck item={item} disabled={!canTick} onTick={onTick} />
      ) : (
        <span className="agenda-icon">
          <CalendarIcon item={item} />
        </span>
      )}
      <button className="agenda-item" type="button" onClick={onOpen}>
        <strong>{item.title}</strong>
        <small>
          {kindName(item)}
          {item.detail && ` · ${item.detail}`}
          {isOpen && (
            <>
              {" "}
              · <span className={isLate(item, today) ? "is-overdue" : undefined}>{dueLabel(item.date)}</span>
            </>
          )}
        </small>
      </button>
    </li>
  );
}
