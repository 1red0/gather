"use client";

import { capitalize } from "@/shared/client/format";
import { locale, t } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";

import type { ShownMonth } from "../hooks/useShownMonth";
import { addMonths, monthOf, type CalendarKind } from "../model/calendar";
import { DateJump } from "./DateJump";

const KIND_ICON: Record<CalendarKind, string> = { event: "rings", task: "tasks", due: "clock", paid: "check" };

const monthName = (month: string) =>
  capitalize(new Date(`${month}-01T12:00:00`).toLocaleDateString(locale(), { month: "long", year: "numeric" }));

function MonthButton({ label, arrow, onClick }: { label: string; arrow: string; onClick: () => void }) {
  return (
    <button className="icon-button" type="button" aria-label={label} title={label} onClick={onClick}>
      {arrow}
    </button>
  );
}

/** The month on screen and the way to others, and which kinds of items are shown. */
export function CalendarBar({
  shown: { month, selected, showMonth, showDay },
  today,
  kinds,
  hidden,
  onToggleKind,
}: {
  shown: ShownMonth;
  today: string;
  /** What there is to show or hide. */
  kinds: readonly CalendarKind[];
  hidden: ReadonlySet<CalendarKind>;
  onToggleKind: (kind: CalendarKind) => void;
}) {
  const kindLabel: Record<CalendarKind, string> = {
    event: t("Wedding"),
    task: t("To-do"),
    due: t("Payments due"),
    paid: t("Payments made"),
  };
  return (
    <div className="calendar-bar">
      <div className="calendar-months">
        <MonthButton label={t("Previous month")} arrow="‹" onClick={() => showMonth(addMonths(month, -1))} />
        <h2 aria-live="polite">{monthName(month)}</h2>
        <MonthButton label={t("Next month")} arrow="›" onClick={() => showMonth(addMonths(month, 1))} />
        <DateJump day={selected ?? (monthOf(today) === month ? today : `${month}-01`)} onPick={showDay} />
        <button className="button button-secondary" type="button" onClick={() => showDay(today)}>
          {t("Today")}
        </button>
      </div>
      <div className="calendar-kinds" role="group" aria-label={t("Show in the calendar")}>
        {kinds.map((kind) => (
          <button
            key={kind}
            type="button"
            className={`is-${kind}`}
            aria-pressed={!hidden.has(kind)}
            onClick={() => onToggleKind(kind)}
          >
            <NavIcon name={KIND_ICON[kind]} />
            {kindLabel[kind]}
          </button>
        ))}
      </div>
    </div>
  );
}
