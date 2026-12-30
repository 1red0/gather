"use client";

import { capitalize } from "@/shared/client/format";
import { locale, t } from "@/shared/i18n";

import type { ItemDrag } from "../hooks/useItemDrag";
import type { ShownMonth } from "../hooks/useShownMonth";
import { monthOf, type CalendarKind } from "../model/calendar";
import { CalendarKinds } from "./CalendarKinds";
import { DateJump } from "./DateJump";

const monthName = (month: string) =>
  capitalize(new Date(`${month}-01T12:00:00`).toLocaleDateString(locale(), { month: "long", year: "numeric" }));

function MonthButton({
  label,
  arrow,
  drag,
  onClick,
}: {
  label: string;
  arrow: string;
  drag: ReturnType<ItemDrag["arrowFor"]>;
  onClick: () => void;
}) {
  return (
    <button className="icon-button" type="button" aria-label={label} title={label} onClick={onClick} {...drag}>
      {arrow}
    </button>
  );
}

/** The month on screen and the way to others, and which kinds of items are shown. */
export function CalendarBar({
  shown: { month, selected, stepMonth, showDay },
  today,
  drag,
  hidden,
  onToggleKind,
}: {
  shown: ShownMonth;
  today: string;
  drag: ItemDrag;
  hidden: ReadonlySet<CalendarKind>;
  onToggleKind: (kind: CalendarKind) => void;
}) {
  return (
    <div className="calendar-bar">
      <div className="calendar-months">
        <MonthButton label={t("Previous month")} arrow="‹" drag={drag.arrowFor(-1)} onClick={() => stepMonth(-1)} />
        <h2 aria-live="polite">{monthName(month)}</h2>
        <MonthButton label={t("Next month")} arrow="›" drag={drag.arrowFor(1)} onClick={() => stepMonth(1)} />
        <DateJump day={selected ?? (monthOf(today) === month ? today : `${month}-01`)} onPick={showDay} />
        <button className="button button-secondary" type="button" onClick={() => showDay(today)}>
          {t("Today")}
        </button>
      </div>
      <CalendarKinds hidden={hidden} onToggle={onToggleKind} />
    </div>
  );
}
