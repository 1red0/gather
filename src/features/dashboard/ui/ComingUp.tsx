"use client";

import { daysUntil, dueLabel, formatDate } from "@/shared/client/format";
import { t } from "@/shared/i18n";
import { PanelHeading } from "@/shared/ui/Panel";
import { PlannerLink } from "@/shared/ui/PlannerLink";

import type { UpcomingItem } from "../model/upcoming";

function UpcomingRow({ kind, title, note, due, href }: Omit<UpcomingItem, "key">) {
  const overdue = due !== null && daysUntil(due) < 0;
  return (
    <li>
      <PlannerLink href={href}>
        <span className={`upcoming-kind kind-${kind}`}>{kind === "task" ? t("To-do") : t("Payment")}</span>
        <span className="upcoming-title">
          {title}
          {note && <small>{note}</small>}
        </span>
        <span className={`upcoming-due${overdue ? " is-overdue" : ""}`}>
          {due ? `${formatDate(due)} · ${dueLabel(due)}` : t("No date")}
        </span>
      </PlannerLink>
    </li>
  );
}

/** The next to-dos and payments. */
export function ComingUp({ items }: { items: UpcomingItem[] }) {
  return (
    <section className="insight-panel">
      <PanelHeading
        eyebrow={t("NEXT UP")}
        icon="event"
        title={t("Coming up")}
        aside={<PlannerLink href="/tasks">{t("All tasks")}</PlannerLink>}
      />
      {items.length ? (
        <ul className="upcoming-list">
          {items.map(({ key, ...item }) => (
            <UpcomingRow key={key} {...item} />
          ))}
        </ul>
      ) : (
        <p className="panel-empty">
          {t("Nothing pending.")} <PlannerLink href="/tasks">{t("Add a task")}</PlannerLink>{" "}
          {t("or set payment due dates on your vendors.")}
        </p>
      )}
    </section>
  );
}
