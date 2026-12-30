"use client";

import { useState } from "react";

import { t, tn } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";
import { usePlanner } from "@/shared/ui/PlannerContext";

import { kindsFor, type CalendarKind } from "../model/calendar";

const KIND_ICON: Record<CalendarKind, string> = { event: "rings", task: "tasks", due: "clock", paid: "check" };

const kindLabels = (): Record<CalendarKind, string> => ({
  event: t("Wedding"),
  task: t("To-do"),
  due: t("Payments due"),
  paid: t("Payments made"),
});

/** Which kinds of items are shown; on phones they fold into one button. */
export function CalendarKinds({
  hidden,
  onToggle,
}: {
  hidden: ReadonlySet<CalendarKind>;
  onToggle: (kind: CalendarKind) => void;
}) {
  const { seesBudget } = usePlanner();
  const [open, setOpen] = useState(false);
  const labels = kindLabels();
  return (
    <>
      <button
        className="button button-secondary calendar-kinds-toggle"
        type="button"
        aria-expanded={open}
        aria-controls="calendar-kinds"
        onClick={() => setOpen(!open)}
      >
        {t("What to show")}
        {hidden.size > 0 && <span>{tn(hidden.size, "{n} kind hidden", "{n} kinds hidden")}</span>}
      </button>
      <div
        className={`calendar-kinds${open ? " is-open" : ""}`}
        id="calendar-kinds"
        role="group"
        aria-label={t("Show in the calendar")}
      >
        {kindsFor(seesBudget).map((kind) => (
          <button
            key={kind}
            type="button"
            className={`is-${kind}`}
            aria-pressed={!hidden.has(kind)}
            onClick={() => onToggle(kind)}
          >
            <NavIcon name={KIND_ICON[kind]} />
            {labels[kind]}
          </button>
        ))}
      </div>
    </>
  );
}

/** What the dots on the days mean, on phones. */
export function DotLegend({ hidden }: { hidden: ReadonlySet<CalendarKind> }) {
  const { seesBudget } = usePlanner();
  const labels = kindLabels();
  return (
    <ul className="calendar-legend">
      {kindsFor(seesBudget)
        .filter((kind) => !hidden.has(kind))
        .map((kind) => (
          <li key={kind}>
            <span className={`is-${kind}`} aria-hidden="true" />
            {labels[kind]}
          </li>
        ))}
    </ul>
  );
}
