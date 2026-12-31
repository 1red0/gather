"use client";

import type { ReactNode, Ref } from "react";

import { longDate } from "@/shared/client/event-details";
import { capitalize, formatDate } from "@/shared/client/format";
import { t, tn } from "@/shared/i18n";
import { PanelTitle } from "@/shared/ui/PageTitle";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { PlannerLink } from "@/shared/ui/PlannerLink";

/** That hidden kinds have something here too, and the way to see it. */
export function HiddenNote({ count, onShow }: { count: number; onShow: () => void }) {
  if (count === 0) return null;
  return (
    <p className="panel-note calendar-hidden-note">
      {tn(count, "{n} item here is hidden.", "{n} items here are hidden.")}{" "}
      <button className="link-button" type="button" onClick={onShow}>
        {t("Show")}
      </button>
    </p>
  );
}

/** Says that nothing is on the day or in the month, with the way to the nearest day that has something. */
export function EmptyAgenda({
  selected,
  nearest,
  today,
  onShow,
}: {
  selected: string | null;
  nearest: string | null;
  today: string;
  onShow: (day: string) => void;
}) {
  if (selected) return <p className="panel-empty">{t("Nothing on this day.")}</p>;
  return (
    <p className="panel-empty">
      {t("Nothing this month.")}{" "}
      {nearest && (
        <button className="link-button" type="button" onClick={() => onShow(nearest)}>
          {nearest > today
            ? t("Next: {date}", { date: formatDate(nearest) })
            : t("Latest: {date}", { date: formatDate(nearest) })}
        </button>
      )}
    </p>
  );
}

/** The panel beside the month: the picked day or the whole month, and the button for a new task. */
export function AgendaPanel({
  ref,
  selected,
  isWeddingDay,
  undated,
  onWholeMonth,
  onAddTask,
  children,
}: {
  ref: Ref<HTMLElement>;
  selected: string | null;
  isWeddingDay: boolean;
  /** To-dos without a date, which the calendar can't show. */
  undated: number;
  onWholeMonth: () => void;
  onAddTask: () => void;
  children: ReactNode;
}) {
  const { canEdit } = usePlanner();
  return (
    <section ref={ref} className="insight-panel calendar-agenda" aria-labelledby="agenda-title">
      <div className="panel-heading">
        <div>
          <PanelTitle icon={selected ? "calendar" : "list"} id="agenda-title">
            {selected ? capitalize(longDate(selected)) : t("The whole month")}
          </PanelTitle>
          {selected && (
            <button className="link-button" type="button" onClick={onWholeMonth}>
              {t("Show the whole month")}
            </button>
          )}
        </div>
        {canEdit && (
          <button className="button button-primary" type="button" onClick={onAddTask}>
            <span aria-hidden="true">+</span> {t("Add task")}
          </button>
        )}
      </div>
      {children}
      {isWeddingDay && (
        <p className="panel-note">
          <PlannerLink href="/event/day">{t("The day hour by hour")}</PlannerLink>
        </p>
      )}
      {!selected && undated > 0 && (
        <p className="panel-note">
          {tn(undated, "{n} to-do has no date, so it isn't here.", "{n} to-dos have no date, so they aren't here.")}{" "}
          <PlannerLink href="/tasks">{t("All tasks")}</PlannerLink>
        </p>
      )}
    </section>
  );
}
